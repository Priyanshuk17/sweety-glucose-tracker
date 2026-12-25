import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getSlotOrder } from '../src/constants/slots.js';
import { getPreviousMonthRange } from '../src/utils/dates.js';
import { signToken } from '../src/utils/jwt.js';

function createFakeReportsDb(seedRows = []) {
  return {
    async query(sql, params = []) {
      const [userId, startDate, endDate] = params;
      const filtered = seedRows
        .filter(
          (row) =>
            row.user_id === userId &&
            row.reading_date >= startDate &&
            row.reading_date <= endDate
        )
        .sort((a, b) => {
          if (a.reading_date !== b.reading_date) {
            return a.reading_date.localeCompare(b.reading_date);
          }
          return getSlotOrder(a.slot) - getSlotOrder(b.slot);
        })
        .map((row) => ({
          id: row.id,
          date: row.reading_date,
          slot: row.slot,
          value: row.value,
        }));

      return { rows: filtered, rowCount: filtered.length };
    },
  };
}

describe('Reports API', () => {
  let token;
  let otherUserToken;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key-for-sweety';
    token = signToken({ id: 1, email: 'u1@sweety.app', name: 'User One' });
    otherUserToken = signToken({ id: 2, email: 'u2@sweety.app', name: 'User Two' });
  });

  it('computes daily, month-to-date, and previous-month stats rounded to 1 decimal', async () => {
    const db = createFakeReportsDb([
      // Previous month (Sep 2026)
      { id: 1, user_id: 1, reading_date: '2026-09-01', slot: 'morning_fasting', value: 100 },
      { id: 2, user_id: 1, reading_date: '2026-09-30', slot: 'after_lunch', value: 160 },
      { id: 3, user_id: 1, reading_date: '2026-09-15', slot: 'after_dinner', value: 131 },
      // MTD (Oct 1 - Oct 15 2026)
      { id: 4, user_id: 1, reading_date: '2026-10-01', slot: 'morning_fasting', value: 90 },
      { id: 5, user_id: 1, reading_date: '2026-10-15', slot: 'morning_fasting', value: 100 },
      { id: 6, user_id: 1, reading_date: '2026-10-15', slot: 'after_lunch', value: 141 },
      // After selected date (excluded from MTD)
      { id: 7, user_id: 1, reading_date: '2026-10-16', slot: 'morning_fasting', value: 250 },
      // Another user's reading (excluded)
      { id: 8, user_id: 2, reading_date: '2026-10-15', slot: 'after_dinner', value: 400 },
    ]);

    const app = createApp({ db });
    const res = await request(app)
      .get('/api/reports?date=2026-10-15')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.date).toBe('2026-10-15');

    expect(res.body.daily).toMatchObject({
      startDate: '2026-10-15',
      endDate: '2026-10-15',
      rangeLabel: '15 Oct 2026',
      count: 2,
      highest: 141,
      lowest: 100,
      average: 120.5,
    });
    expect(res.body.daily.readings.map((r) => r.slotLabel)).toEqual([
      'Morning (fasting)',
      'After lunch',
    ]);

    expect(res.body.monthToDate).toMatchObject({
      startDate: '2026-10-01',
      endDate: '2026-10-15',
      rangeLabel: '1 Oct – 15 Oct 2026',
      count: 3,
      highest: 141,
      lowest: 90,
      average: 110.3,
    });

    expect(res.body.monthly).toMatchObject({
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      rangeLabel: '1 Sep – 30 Sep 2026',
      count: 3,
      highest: 160,
      lowest: 100,
      average: 130.3,
    });
  });

  it('returns empty report state cleanly when a user has no readings', async () => {
    const db = createFakeReportsDb([
      { id: 1, user_id: 1, reading_date: '2026-10-15', slot: 'morning_fasting', value: 110 },
    ]);
    const app = createApp({ db });

    const res = await request(app)
      .get('/api/reports?date=2026-10-15')
      .set('Authorization', `Bearer ${otherUserToken}`);

    expect(res.status).toBe(200);
    expect(res.body.daily).toMatchObject({ count: 0, highest: null, lowest: null, average: null });
    expect(res.body.daily.readings).toEqual([]);
    expect(res.body.monthToDate.count).toBe(0);
    expect(res.body.monthly.count).toBe(0);
  });

  it('handles January rollover and leap-year February ranges', () => {
    expect(getPreviousMonthRange('2026-01-10')).toEqual({
      startDate: '2025-12-01',
      endDate: '2025-12-31',
    });

    expect(getPreviousMonthRange('2024-03-05')).toEqual({
      startDate: '2024-02-01',
      endDate: '2024-02-29',
    });

    expect(getPreviousMonthRange('2026-03-05')).toEqual({
      startDate: '2026-02-01',
      endDate: '2026-02-28',
    });
  });

  it('rejects invalid date query strings with 400', async () => {
    const app = createApp({ db: createFakeReportsDb() });
    const res = await request(app)
      .get('/api/reports?date=2026-02-30')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
  });
});
