import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createReportCache } from '../src/cache/reportCache.js';
import { signToken } from '../src/utils/jwt.js';

function createFakeRedis() {
  const store = new Map();
  return {
    status: 'ready',
    store,
    async connect() {
      this.status = 'ready';
    },
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async set(key, value) {
      store.set(key, value);
      return 'OK';
    },
    async scan(_cursor, _matchWord, pattern) {
      const prefix = pattern.replace('*', '');
      const keys = [...store.keys()].filter((k) => k.startsWith(prefix));
      return ['0', keys];
    },
    async del(...keys) {
      let count = 0;
      for (const k of keys) {
        if (store.delete(k)) count += 1;
      }
      return count;
    },
  };
}

function createCountingDb() {
  const readings = [
    { id: 1, user_id: 1, reading_date: '2026-12-10', slot: 'morning_fasting', value: 105 },
    { id: 2, user_id: 2, reading_date: '2026-12-10', slot: 'morning_fasting', value: 112 },
  ];
  let reportQueries = 0;
  let nextId = 3;

  return {
    getReportQueries: () => reportQueries,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (normalized.includes('reading_date >= $2 AND reading_date <= $3')) {
        reportQueries += 1;
        const [userId, start, end] = params;
        const rows = readings
          .filter(
            (r) =>
              r.user_id === userId && r.reading_date >= start && r.reading_date <= end
          )
          .map((r) => ({ id: r.id, date: r.reading_date, slot: r.slot, value: r.value }));
        return { rows, rowCount: rows.length };
      }

      if (normalized.startsWith('SELECT COUNT(*)::int AS count FROM readings')) {
        const [userId, date] = params;
        const count = readings.filter(
          (r) => r.user_id === userId && r.reading_date === date
        ).length;
        return { rows: [{ count }], rowCount: 1 };
      }

      if (normalized.startsWith('SELECT id FROM readings WHERE user_id = $1 AND reading_date = $2 AND slot = $3')) {
        const [userId, date, slot] = params;
        const match = readings.find(
          (r) => r.user_id === userId && r.reading_date === date && r.slot === slot
        );
        return { rows: match ? [{ id: match.id }] : [], rowCount: match ? 1 : 0 };
      }

      if (normalized.startsWith('INSERT INTO readings')) {
        const [userId, date, slot, value] = params;
        const row = { id: nextId++, user_id: userId, reading_date: date, slot, value };
        readings.push(row);
        return { rows: [{ ...row, date }], rowCount: 1 };
      }

      if (normalized.startsWith('DELETE FROM readings')) {
        const [id, userId] = params;
        const idx = readings.findIndex((r) => r.id === id && r.user_id === userId);
        if (idx === -1) return { rows: [], rowCount: 0 };
        readings.splice(idx, 1);
        return { rows: [{ id }], rowCount: 1 };
      }

      throw new Error(`Unexpected SQL: ${normalized}`);
    },
  };
}

describe('Redis report cache', () => {
  let token1;
  let token2;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key-for-sweety';
    token1 = signToken({ id: 1, email: 'u1@sweety.app', name: 'One' });
    token2 = signToken({ id: 2, email: 'u2@sweety.app', name: 'Two' });
  });

  it('caches report responses per user and invalidates only that user on reading changes', async () => {
    const fakeRedis = createFakeRedis();
    const db = createCountingDb();
    const app = createApp({
      db,
      reportCache: createReportCache({ getClient: () => fakeRedis }),
    });

    // User 1 MISS -> HIT
    const first = await request(app)
      .get('/api/reports?date=2026-12-10')
      .set('Authorization', `Bearer ${token1}`);
    expect(first.status).toBe(200);
    expect(first.headers['x-cache']).toBe('MISS');
    const queriesAfterFirst = db.getReportQueries();

    const second = await request(app)
      .get('/api/reports?date=2026-12-10')
      .set('Authorization', `Bearer ${token1}`);
    expect(second.status).toBe(200);
    expect(second.headers['x-cache']).toBe('HIT');
    expect(db.getReportQueries()).toBe(queriesAfterFirst);

    // Populate User 2 cache
    const u2First = await request(app)
      .get('/api/reports?date=2026-12-10')
      .set('Authorization', `Bearer ${token2}`);
    expect(u2First.headers['x-cache']).toBe('MISS');

    // User 1 creates a reading -> invalidates User 1 only
    const created = await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${token1}`)
      .send({ date: '2026-12-10', slot: 'after_lunch', value: 148 });
    expect(created.status).toBe(201);

    const afterCreate = await request(app)
      .get('/api/reports?date=2026-12-10')
      .set('Authorization', `Bearer ${token1}`);
    expect(afterCreate.headers['x-cache']).toBe('MISS');
    expect(afterCreate.body.daily.count).toBe(2);

    // User 2 cache remains HIT
    const u2Second = await request(app)
      .get('/api/reports?date=2026-12-10')
      .set('Authorization', `Bearer ${token2}`);
    expect(u2Second.headers['x-cache']).toBe('HIT');

    // User 1 deletes a reading -> invalidates User 1 again
    await request(app)
      .delete(`/api/readings/${created.body.reading.id}`)
      .set('Authorization', `Bearer ${token1}`);
    const afterDelete = await request(app)
      .get('/api/reports?date=2026-12-10')
      .set('Authorization', `Bearer ${token1}`);
    expect(afterDelete.headers['x-cache']).toBe('MISS');
    expect(afterDelete.body.daily.count).toBe(1);
  });

  it('degrades gracefully to DB queries if Redis throws an error', async () => {
    const brokenRedis = {
      status: 'ready',
      async get() {
        throw new Error('Redis down');
      },
      async set() {
        throw new Error('Redis down');
      },
      async scan() {
        throw new Error('Redis down');
      },
    };
    const db = createCountingDb();
    const app = createApp({
      db,
      reportCache: createReportCache({ getClient: () => brokenRedis }),
    });

    const res = await request(app)
      .get('/api/reports?date=2026-12-10')
      .set('Authorization', `Bearer ${token1}`);
    expect(res.status).toBe(200);
    expect(res.body.daily.count).toBe(1);
  });
});
