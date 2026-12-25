import { getTodayDateString, isValidDateString } from '../utils/dates.js';
import { processDailyReminders } from '../jobs/reminderService.js';

function serializeReminder(row) {
  return {
    id: row.id,
    date: row.date,
    readingsCount: Number(row.readings_count),
    message: row.message,
    createdAt: row.created_at,
  };
}

export async function listReminders(req, res) {
  const db = req.app.locals.db;
  const result = await db.query(
    `SELECT
       id,
       TO_CHAR(reminder_date, 'YYYY-MM-DD') AS date,
       readings_count,
       message,
       created_at
     FROM reminder_logs
     WHERE user_id = $1
     ORDER BY reminder_date DESC, created_at DESC
     LIMIT 30`,
    [req.user.id]
  );

  res.json({ reminders: result.rows.map(serializeReminder) });
}

export async function triggerDailyReminders(req, res) {
  const targetDate = req.body?.date ? String(req.body.date).trim() : getTodayDateString();
  if (!isValidDateString(targetDate)) {
    res.status(400).json({ error: 'Please provide a valid date in YYYY-MM-DD format.' });
    return;
  }

  const enqueue = req.app.locals.enqueueReminderJob;
  if (enqueue && process.env.REDIS_URL) {
    const job = await enqueue(targetDate);
    if (job) {
      res.status(202).json({
        queued: true,
        jobId: job.id,
        date: targetDate,
      });
      return;
    }
  }

  const summary = await processDailyReminders(req.app.locals.db, targetDate);
  res.json({
    queued: false,
    ...summary,
  });
}
