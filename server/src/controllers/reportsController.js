import { getSlotLabel } from '../constants/slots.js';
import {
  formatDisplayRange,
  getMonthToDateRange,
  getPreviousMonthRange,
  getTodayDateString,
  isValidDateString,
} from '../utils/dates.js';
import { computeStats } from '../utils/reportStats.js';

const SLOT_ORDER_SQL = `
  CASE slot
    WHEN 'morning_fasting' THEN 1
    WHEN 'after_breakfast' THEN 2
    WHEN 'after_lunch' THEN 3
    WHEN 'after_dinner' THEN 4
    ELSE 5
  END
`;

function serializeReportReading(row) {
  return {
    id: row.id,
    date: row.date,
    slot: row.slot,
    slotLabel: getSlotLabel(row.slot),
    value: Number(row.value),
  };
}

async function fetchReadingsInRange(db, userId, startDate, endDate) {
  const result = await db.query(
    `SELECT
       id,
       TO_CHAR(reading_date, 'YYYY-MM-DD') AS date,
       slot,
       value
     FROM readings
     WHERE user_id = $1
       AND reading_date >= $2
       AND reading_date <= $3
     ORDER BY reading_date ASC, ${SLOT_ORDER_SQL} ASC`,
    [userId, startDate, endDate]
  );

  return result.rows.map(serializeReportReading);
}

function buildReportSection(title, startDate, endDate, readings) {
  return {
    title,
    startDate,
    endDate,
    rangeLabel: formatDisplayRange(startDate, endDate),
    ...computeStats(readings),
    readings,
  };
}

export async function computeReportsForUser(db, userId, selectedDate) {
  const mtdRange = getMonthToDateRange(selectedDate);
  const prevMonthRange = getPreviousMonthRange(selectedDate);

  const [dailyReadings, mtdReadings, monthlyReadings] = await Promise.all([
    fetchReadingsInRange(db, userId, selectedDate, selectedDate),
    fetchReadingsInRange(db, userId, mtdRange.startDate, mtdRange.endDate),
    fetchReadingsInRange(db, userId, prevMonthRange.startDate, prevMonthRange.endDate),
  ]);

  return {
    date: selectedDate,
    daily: buildReportSection('Daily', selectedDate, selectedDate, dailyReadings),
    monthToDate: buildReportSection(
      'Month-to-date',
      mtdRange.startDate,
      mtdRange.endDate,
      mtdReadings
    ),
    monthly: buildReportSection(
      'Monthly',
      prevMonthRange.startDate,
      prevMonthRange.endDate,
      monthlyReadings
    ),
  };
}

export async function getReportsWithCache(req, res, targetUserId, selectedDate) {
  const db = req.app.locals.db;
  const reportCache = req.app.locals.reportCache;

  if (reportCache?.isEnabled()) {
    const cached = await reportCache.get(targetUserId, selectedDate);
    if (cached) {
      res.set('X-Cache', 'HIT');
      res.json(cached);
      return;
    }
  }

  const payload = await computeReportsForUser(db, targetUserId, selectedDate);

  if (reportCache?.isEnabled()) {
    await reportCache.set(targetUserId, selectedDate, payload);
    res.set('X-Cache', 'MISS');
  } else {
    res.set('X-Cache', 'BYPASS');
  }

  res.json(payload);
}

export async function getReports(req, res) {
  const selectedDate = req.query.date ? String(req.query.date).trim() : getTodayDateString();

  if (!isValidDateString(selectedDate)) {
    res.status(400).json({ error: 'Please provide a valid date in YYYY-MM-DD format.' });
    return;
  }

  await getReportsWithCache(req, res, req.user.id, selectedDate);
}
