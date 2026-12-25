import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { processDailyReminders } from '../src/jobs/reminderService.js';
import { signToken } from '../src/utils/jwt.js';

function createFakeReminderDb() {
  const users = [
    { id: 1, name: 'Priya Sharma', email: 'priya@sweety.app' },
    { id: 2, name: 'Aarav Patel', email: 'aarav@sweety.app' },
  ];
  const readings = [
    // Priya has 3 readings on 2026-12-25 (< 4 -> gets reminder)
    { user_id: 1, reading_date: '2026-12-25', slot: 'morning_fasting' },
    { user_id: 1, reading_date: '2026-12-25', slot: 'after_breakfast' },
    { user_id: 1, reading_date: '2026-12-25', slot: 'after_lunch' },
    // Aarav has all 4 readings on 2026-12-25 (skipped)
    { user_id: 2, reading_date: '2026-12-25', slot: 'morning_fasting' },
    { user_id: 2, reading_date: '2026-12-25', slot: 'after_breakfast' },
    { user_id: 2, reading_date: '2026-12-25', slot: 'after_lunch' },
    { user_id: 2, reading_date: '2026-12-25', slot: 'after_dinner' },
  ];
  const logs = [];
  let nextId = 1;

  return {
    logs,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.includes('FROM users u LEFT JOIN readings r')) {
        const [date, limit] = params;
        const rows = users
          .map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            readings_count: readings.filter(
              (r) => r.user_id === u.id && r.reading_date === date
            ).length,
          }))
          .filter((u) => u.readings_count < limit);
        return { rows, rowCount: rows.length };
      }

      if (normalized.startsWith('INSERT INTO reminder_logs')) {
        const [userId, date, count, message] = params;
        const exists = logs.some(
          (l) => l.user_id === userId && l.reminder_date === date
        );
        if (exists) {
          return { rows: [], rowCount: 0 };
        }
        const row = {
          id: nextId++,
          user_id: userId,
          reminder_date: date,
          date,
          readings_count: count,
          message,
          created_at: '2026-12-25T14:30:00Z',
        };
        logs.push(row);
        return { rows: [row], rowCount: 1 };
      }

      if (normalized.includes('FROM reminder_logs WHERE user_id = $1')) {
        const [userId] = params;
        const rows = logs.filter((l) => l.user_id === userId);
        return { rows, rowCount: rows.length };
      }

      throw new Error(`Unexpected SQL: ${normalized}`);
    },
  };
}

describe('BullMQ Daily Reminders', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key-for-sweety';
    delete process.env.REDIS_URL;
  });

  it('logs reminders only for users with fewer than 4 readings and stays idempotent', async () => {
    const db = createFakeReminderDb();

    const firstRun = await processDailyReminders(db, '2026-12-25');
    expect(firstRun.checkedUsers).toBe(1);
    expect(firstRun.remindersCreated).toBe(1);
    expect(firstRun.reminders[0].message).toContain('3 of 4 readings');
    expect(firstRun.reminders[0].message).toContain('1 more reading');

    // Re-running on same date must not insert duplicates
    const secondRun = await processDailyReminders(db, '2026-12-25');
    expect(secondRun.remindersCreated).toBe(0);
    expect(db.logs).toHaveLength(1);
  });

  it('returns only the logged-in user reminders and supports manual trigger', async () => {
    const db = createFakeReminderDb();
    const priyaToken = signToken({ id: 1, email: 'priya@sweety.app', name: 'Priya' });
    const aaravToken = signToken({ id: 2, email: 'aarav@sweety.app', name: 'Aarav' });
    const app = createApp({ db, enqueueReminderJob: null });

    const runRes = await request(app)
      .post('/api/reminders/run')
      .set('Authorization', `Bearer ${priyaToken}`)
      .send({ date: '2026-12-25' });
    expect(runRes.status).toBe(200);
    expect(runRes.body.remindersCreated).toBe(1);

    const priyaList = await request(app)
      .get('/api/reminders')
      .set('Authorization', `Bearer ${priyaToken}`);
    expect(priyaList.body.reminders).toHaveLength(1);

    const aaravList = await request(app)
      .get('/api/reminders')
      .set('Authorization', `Bearer ${aaravToken}`);
    expect(aaravList.body.reminders).toHaveLength(0);
  });
});
