import {
  MAX_READINGS_PER_DAY,
  getDuplicateSlotMessage,
  getSlotLabel,
} from '../constants/slots.js';
import { getTodayDateString, isValidDateString } from '../utils/dates.js';
import { validateReadingInput } from '../validators/readingValidator.js';

const SLOT_ORDER_SQL = `
  CASE slot
    WHEN 'morning_fasting' THEN 1
    WHEN 'after_breakfast' THEN 2
    WHEN 'after_lunch' THEN 3
    WHEN 'after_dinner' THEN 4
    ELSE 5
  END
`;

function serializeReading(row) {
  return {
    id: row.id,
    userId: row.user_id,
    date: row.date,
    slot: row.slot,
    slotLabel: getSlotLabel(row.slot),
    value: Number(row.value),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseReadingId(rawId) {
  if (!/^\d+$/.test(String(rawId))) return null;
  const id = Number(rawId);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function checkDailyConstraints(db, { userId, date, slot, excludeId = null }) {
  const countParams = excludeId ? [userId, date, excludeId] : [userId, date];
  const countQuery = excludeId
    ? `SELECT COUNT(*)::int AS count FROM readings WHERE user_id = $1 AND reading_date = $2 AND id <> $3`
    : `SELECT COUNT(*)::int AS count FROM readings WHERE user_id = $1 AND reading_date = $2`;

  const countResult = await db.query(countQuery, countParams);
  const existingCount = Number(countResult.rows[0]?.count ?? 0);

  if (existingCount >= MAX_READINGS_PER_DAY) {
    return {
      status: 409,
      error: 'You can add only 4 readings per day.',
      field: 'date',
    };
  }

  const slotParams = excludeId ? [userId, date, slot, excludeId] : [userId, date, slot];
  const slotQuery = excludeId
    ? `SELECT id FROM readings WHERE user_id = $1 AND reading_date = $2 AND slot = $3 AND id <> $4 LIMIT 1`
    : `SELECT id FROM readings WHERE user_id = $1 AND reading_date = $2 AND slot = $3 LIMIT 1`;

  const slotResult = await db.query(slotQuery, slotParams);
  if (slotResult.rows.length > 0) {
    return {
      status: 409,
      error: getDuplicateSlotMessage(slot),
      field: 'slot',
    };
  }

  return null;
}

export async function listReadings(req, res) {
  const db = req.app.locals.db;
  const conditions = ['user_id = $1'];
  const params = [req.user.id];

  if (req.query.date) {
    if (!isValidDateString(req.query.date)) {
      res.status(400).json({ error: 'Invalid date filter. Use YYYY-MM-DD.' });
      return;
    }
    params.push(req.query.date);
    conditions.push(`reading_date = $${params.length}`);
  }

  const whereClause = conditions.join(' AND ');
  const result = await db.query(
    `SELECT
       id,
       user_id,
       TO_CHAR(reading_date, 'YYYY-MM-DD') AS date,
       slot,
       value,
       created_at,
       updated_at
     FROM readings
     WHERE ${whereClause}
     ORDER BY reading_date DESC, ${SLOT_ORDER_SQL} ASC`,
    params
  );

  res.json({
    readings: result.rows.map(serializeReading),
  });
}

export async function getReadingById(req, res) {
  const db = req.app.locals.db;
  const id = parseReadingId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid reading ID.' });
    return;
  }

  const result = await db.query(
    `SELECT
       id,
       user_id,
       TO_CHAR(reading_date, 'YYYY-MM-DD') AS date,
       slot,
       value,
       created_at,
       updated_at
     FROM readings
     WHERE id = $1 AND user_id = $2`,
    [id, req.user.id]
  );

  if (result.rows.length === 0) {
    res.status(404).json({ error: 'Reading not found.' });
    return;
  }

  res.json({ reading: serializeReading(result.rows[0]) });
}

export async function createReading(req, res) {
  const db = req.app.locals.db;
  const validation = validateReadingInput(req.body, {
    today: getTodayDateString(),
  });

  if (!validation.isValid) {
    res.status(400).json({
      error: validation.error,
      errors: validation.errors,
    });
    return;
  }

  const { date, slot, value } = validation.data;
  const constraintError = await checkDailyConstraints(db, {
    userId: req.user.id,
    date,
    slot,
  });

  if (constraintError) {
    res.status(constraintError.status).json({
      error: constraintError.error,
      errors: { [constraintError.field]: constraintError.error },
    });
    return;
  }

  try {
    const result = await db.query(
      `INSERT INTO readings (user_id, reading_date, slot, value)
       VALUES ($1, $2, $3, $4)
       RETURNING
         id,
         user_id,
         TO_CHAR(reading_date, 'YYYY-MM-DD') AS date,
         slot,
         value,
         created_at,
         updated_at`,
      [req.user.id, date, slot, value]
    );

    res.status(201).json({ reading: serializeReading(result.rows[0]) });
  } catch (error) {
    if (error.code === '23505') {
      const message = getDuplicateSlotMessage(slot);
      res.status(409).json({
        error: message,
        errors: { slot: message },
      });
      return;
    }
    throw error;
  }
}

export async function updateReading(req, res) {
  const db = req.app.locals.db;
  const id = parseReadingId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid reading ID.' });
    return;
  }

  const existing = await db.query(
    `SELECT id FROM readings WHERE id = $1 AND user_id = $2`,
    [id, req.user.id]
  );

  if (existing.rows.length === 0) {
    res.status(404).json({ error: 'Reading not found.' });
    return;
  }

  const validation = validateReadingInput(req.body, {
    today: getTodayDateString(),
  });

  if (!validation.isValid) {
    res.status(400).json({
      error: validation.error,
      errors: validation.errors,
    });
    return;
  }

  const { date, slot, value } = validation.data;
  const constraintError = await checkDailyConstraints(db, {
    userId: req.user.id,
    date,
    slot,
    excludeId: id,
  });

  if (constraintError) {
    res.status(constraintError.status).json({
      error: constraintError.error,
      errors: { [constraintError.field]: constraintError.error },
    });
    return;
  }

  try {
    const result = await db.query(
      `UPDATE readings
       SET reading_date = $1,
           slot = $2,
           value = $3,
           updated_at = NOW()
       WHERE id = $4 AND user_id = $5
       RETURNING
         id,
         user_id,
         TO_CHAR(reading_date, 'YYYY-MM-DD') AS date,
         slot,
         value,
         created_at,
         updated_at`,
      [date, slot, value, id, req.user.id]
    );

    res.json({ reading: serializeReading(result.rows[0]) });
  } catch (error) {
    if (error.code === '23505') {
      const message = getDuplicateSlotMessage(slot);
      res.status(409).json({
        error: message,
        errors: { slot: message },
      });
      return;
    }
    throw error;
  }
}

export async function deleteReading(req, res) {
  const db = req.app.locals.db;
  const id = parseReadingId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid reading ID.' });
    return;
  }

  const result = await db.query(
    `DELETE FROM readings
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [id, req.user.id]
  );

  if (result.rows.length === 0) {
    res.status(404).json({ error: 'Reading not found.' });
    return;
  }

  res.status(204).send();
}
