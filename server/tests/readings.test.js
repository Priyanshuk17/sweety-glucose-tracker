import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getSlotOrder } from '../src/constants/slots.js';
import { getTodayDateString } from '../src/utils/dates.js';
import { signToken } from '../src/utils/jwt.js';

function createFakeReadingsDb() {
  const rows = [];
  let nextId = 1;

  return {
    rows,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('SELECT COUNT(*)::int AS count FROM readings')) {
        const [userId, date, excludeId] = params;
        const count = rows.filter(
          (r) =>
            r.user_id === userId &&
            r.reading_date === date &&
            (excludeId === undefined || r.id !== excludeId)
        ).length;
        return { rows: [{ count }], rowCount: 1 };
      }

      if (normalized.startsWith('SELECT id FROM readings WHERE user_id = $1 AND reading_date = $2 AND slot = $3')) {
        const [userId, date, slot, excludeId] = params;
        const match = rows.find(
          (r) =>
            r.user_id === userId &&
            r.reading_date === date &&
            r.slot === slot &&
            (excludeId === undefined || r.id !== excludeId)
        );
        return { rows: match ? [{ id: match.id }] : [], rowCount: match ? 1 : 0 };
      }

      if (normalized.startsWith('SELECT id FROM readings WHERE id = $1 AND user_id = $2')) {
        const [id, userId] = params;
        const match = rows.find((r) => r.id === id && r.user_id === userId);
        return { rows: match ? [{ id: match.id }] : [], rowCount: match ? 1 : 0 };
      }

      if (normalized.startsWith('INSERT INTO readings')) {
        const [userId, date, slot, value] = params;
        if (rows.some((r) => r.user_id === userId && r.reading_date === date && r.slot === slot)) {
          const err = new Error('duplicate');
          err.code = '23505';
          throw err;
        }
        const row = {
          id: nextId++,
          user_id: userId,
          reading_date: date,
          slot,
          value,
          created_at: '2026-12-01T08:00:00Z',
          updated_at: '2026-12-01T08:00:00Z',
        };
        rows.push(row);
        return {
          rows: [{ ...row, date: row.reading_date }],
          rowCount: 1,
        };
      }

      if (normalized.startsWith('UPDATE readings')) {
        const [date, slot, value, id, userId] = params;
        const row = rows.find((r) => r.id === id && r.user_id === userId);
        if (!row) return { rows: [], rowCount: 0 };
        row.reading_date = date;
        row.slot = slot;
        row.value = value;
        row.updated_at = '2026-12-01T09:00:00Z';
        return {
          rows: [{ ...row, date: row.reading_date }],
          rowCount: 1,
        };
      }

      if (normalized.startsWith('DELETE FROM readings')) {
        const [id, userId] = params;
        const index = rows.findIndex((r) => r.id === id && r.user_id === userId);
        if (index === -1) return { rows: [], rowCount: 0 };
        rows.splice(index, 1);
        return { rows: [{ id }], rowCount: 1 };
      }

      if (normalized.includes('FROM readings WHERE id = $1 AND user_id = $2')) {
        const [id, userId] = params;
        const row = rows.find((r) => r.id === id && r.user_id === userId);
        return {
          rows: row ? [{ ...row, date: row.reading_date }] : [],
          rowCount: row ? 1 : 0,
        };
      }

      if (normalized.startsWith('SELECT COUNT(*)::int AS total FROM readings WHERE')) {
        const userId = params[0];
        let filtered = rows.filter((r) => r.user_id === userId);
        let idx = 1;
        if (normalized.includes('reading_date = $')) {
          const val = params[idx++];
          filtered = filtered.filter((r) => r.reading_date === val);
        }
        if (normalized.includes('reading_date >= $')) {
          const val = params[idx++];
          filtered = filtered.filter((r) => r.reading_date >= val);
        }
        if (normalized.includes('reading_date <= $')) {
          const val = params[idx++];
          filtered = filtered.filter((r) => r.reading_date <= val);
        }
        if (normalized.includes('slot = $')) {
          const val = params[idx++];
          filtered = filtered.filter((r) => r.slot === val);
        }
        return { rows: [{ total: filtered.length }], rowCount: 1 };
      }

      if (normalized.includes('FROM readings WHERE user_id = $1')) {
        const userId = params[0];
        let filtered = rows.filter((r) => r.user_id === userId);
        let idx = 1;
        if (normalized.includes('reading_date = $')) {
          const val = params[idx++];
          filtered = filtered.filter((r) => r.reading_date === val);
        }
        if (normalized.includes('reading_date >= $')) {
          const val = params[idx++];
          filtered = filtered.filter((r) => r.reading_date >= val);
        }
        if (normalized.includes('reading_date <= $')) {
          const val = params[idx++];
          filtered = filtered.filter((r) => r.reading_date <= val);
        }
        if (normalized.includes('slot = $')) {
          const val = params[idx++];
          filtered = filtered.filter((r) => r.slot === val);
        }

        const sorted = filtered
          .sort((a, b) => {
            if (a.reading_date !== b.reading_date) {
              return b.reading_date.localeCompare(a.reading_date);
            }
            return getSlotOrder(a.slot) - getSlotOrder(b.slot);
          })
          .map((r) => ({ ...r, date: r.reading_date }));

        if (normalized.includes('LIMIT $')) {
          const limit = params[idx++];
          const offset = params[idx++];
          const paged = sorted.slice(offset, offset + limit);
          return { rows: paged, rowCount: paged.length };
        }
        return { rows: sorted, rowCount: sorted.length };
      }

      throw new Error(`Unexpected SQL in fake readings DB: ${normalized}`);
    },
  };
}

describe('Readings API', () => {
  let db;
  let app;
  let user1Token;
  let user2Token;
  const today = getTodayDateString();

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key-for-sweety';
    db = createFakeReadingsDb();
    app = createApp({ db });
    user1Token = signToken({ id: 1, email: 'u1@sweety.app', name: 'User One' });
    user2Token = signToken({ id: 2, email: 'u2@sweety.app', name: 'User Two' });
  });

  it('requires authentication on reading endpoints', async () => {
    const res = await request(app).get('/api/readings');
    expect(res.status).toBe(401);
  });

  it('validates missing value, out-of-range value, decimal value, and future date with exact messages', async () => {
    const missingVal = await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ date: today, slot: 'morning_fasting', value: '' });
    expect(missingVal.status).toBe(400);
    expect(missingVal.body.error).toBe('Please enter a glucose value.');

    const lowVal = await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ date: today, slot: 'morning_fasting', value: 39 });
    expect(lowVal.status).toBe(400);
    expect(lowVal.body.error).toBe('Value must be between 40 and 600 mg/dl.');

    const highVal = await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ date: today, slot: 'morning_fasting', value: 601 });
    expect(highVal.status).toBe(400);
    expect(highVal.body.error).toBe('Value must be between 40 and 600 mg/dl.');

    const decimalVal = await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ date: today, slot: 'morning_fasting', value: 120.5 });
    expect(decimalVal.status).toBe(400);
    expect(decimalVal.body.error).toBe('Value must be between 40 and 600 mg/dl.');

    const futureDate = await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ date: '2099-01-01', slot: 'morning_fasting', value: 110 });
    expect(futureDate.status).toBe(400);
    expect(futureDate.body.error).toBe('Date cannot be in the future.');
  });

  it('prevents duplicate slot readings on the same date', async () => {
    const first = await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ date: today, slot: 'after_lunch', value: 145 });
    expect(first.status).toBe(201);

    const dup = await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ date: today, slot: 'after_lunch', value: 150 });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toBe('You already have an After lunch reading for this date.');
  });

  it('enforces a maximum of 4 readings per day', async () => {
    const slots = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];
    for (const slot of slots) {
      const res = await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ date: today, slot, value: 120 });
      expect(res.status).toBe(201);
    }

    const fifth = await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ date: today, slot: 'after_dinner', value: 130 });
    expect(fifth.status).toBe(409);
    expect(fifth.body.error).toBe('You can add only 4 readings per day.');
  });

  it('allows updating own reading while isolating readings across users', async () => {
    const created = await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ date: today, slot: 'morning_fasting', value: 102 });
    const id = created.body.reading.id;

    // User 1 can update the same slot and value on the same date
    const updated = await request(app)
      .put(`/api/readings/${id}`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ date: today, slot: 'morning_fasting', value: 98 });
    expect(updated.status).toBe(200);
    expect(updated.body.reading.value).toBe(98);

    // User 2 cannot read, update, or delete User 1's reading
    const u2List = await request(app)
      .get('/api/readings')
      .set('Authorization', `Bearer ${user2Token}`);
    expect(u2List.body.readings).toHaveLength(0);

    const u2Get = await request(app)
      .get(`/api/readings/${id}`)
      .set('Authorization', `Bearer ${user2Token}`);
    expect(u2Get.status).toBe(404);

    const u2Put = await request(app)
      .put(`/api/readings/${id}`)
      .set('Authorization', `Bearer ${user2Token}`)
      .send({ date: today, slot: 'morning_fasting', value: 111 });
    expect(u2Put.status).toBe(404);

    const u2Delete = await request(app)
      .delete(`/api/readings/${id}`)
      .set('Authorization', `Bearer ${user2Token}`);
    expect(u2Delete.status).toBe(404);

    // User 1 can delete
    const deleted = await request(app)
      .delete(`/api/readings/${id}`)
      .set('Authorization', `Bearer ${user1Token}`);
    expect(deleted.status).toBe(204);
  });

  it('paginates and filters GET /api/readings', async () => {
    const dates = ['2026-12-01', '2026-12-02', '2026-12-03'];
    for (const d of dates) {
      await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ date: d, slot: 'morning_fasting', value: 100 });
      await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ date: d, slot: 'after_lunch', value: 145 });
    }

    const page1 = await request(app)
      .get('/api/readings?page=1&limit=2')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.readings).toHaveLength(2);
    expect(page1.body.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 6,
      totalPages: 3,
      hasNext: true,
      hasPrev: false,
    });

    const page3 = await request(app)
      .get('/api/readings?page=3&limit=2')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(page3.body.readings).toHaveLength(2);
    expect(page3.body.pagination.hasNext).toBe(false);
    expect(page3.body.pagination.hasPrev).toBe(true);

    const filtered = await request(app)
      .get('/api/readings?slot=after_lunch&from=2026-12-02&to=2026-12-03')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(filtered.body.readings).toHaveLength(2);
    expect(filtered.body.pagination.total).toBe(2);

    const badParams = await request(app)
      .get('/api/readings?page=0&limit=abc')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(badParams.status).toBe(400);
  });
});
