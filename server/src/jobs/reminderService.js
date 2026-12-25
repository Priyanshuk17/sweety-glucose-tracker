import { MAX_READINGS_PER_DAY } from '../constants/slots.js';
import { getTodayDateString } from '../utils/dates.js';

export function buildReminderMessage(name, readingsCount, date) {
  const firstName = (name || 'there').trim().split(/\s+/)[0];
  const remaining = MAX_READINGS_PER_DAY - readingsCount;
  const readingWord = remaining === 1 ? 'reading' : 'readings';
  return `Hi ${firstName}, you have logged ${readingsCount} of ${MAX_READINGS_PER_DAY} readings for ${date}. Please remember to log ${remaining} more ${readingWord}.`;
}

export async function processDailyReminders(db, targetDate = getTodayDateString()) {
  const usersResult = await db.query(
    `SELECT
       u.id,
       u.name,
       u.email,
       COUNT(r.id)::int AS readings_count
     FROM users u
     LEFT JOIN readings r
       ON r.user_id = u.id
       AND r.reading_date = $1
     WHERE u.role = 'patient'
     GROUP BY u.id, u.name, u.email
     HAVING COUNT(r.id) < $2
     ORDER BY u.id ASC`,
    [targetDate, MAX_READINGS_PER_DAY]
  );

  const created = [];

  for (const row of usersResult.rows) {
    const count = Number(row.readings_count);
    const message = buildReminderMessage(row.name, count, targetDate);

    const insertResult = await db.query(
      `INSERT INTO reminder_logs (user_id, reminder_date, readings_count, message)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, reminder_date) DO NOTHING
       RETURNING id, user_id, TO_CHAR(reminder_date, 'YYYY-MM-DD') AS date, readings_count, message, created_at`,
      [row.id, targetDate, count, message]
    );

    if (insertResult.rowCount > 0) {
      const logRow = insertResult.rows[0];
      created.push({
        id: logRow.id,
        userId: logRow.user_id,
        email: row.email,
        date: logRow.date,
        readingsCount: Number(logRow.readings_count),
        message: logRow.message,
        createdAt: logRow.created_at,
      });

      if (process.env.NODE_ENV !== 'test') {
        console.log(`[Reminder] ${row.email}: ${message}`);
      }
    }
  }

  return {
    date: targetDate,
    checkedUsers: usersResult.rows.length,
    remindersCreated: created.length,
    reminders: created,
  };
}
