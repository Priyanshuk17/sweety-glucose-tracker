import bcrypt from 'bcrypt';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

function createFakeAuthDb() {
  const users = [];
  let nextId = 1;

  return {
    users,
    async query(sql, params = []) {
      if (sql.includes('INSERT INTO users')) {
        const [name, email, passwordHash, role = 'patient'] = params;
        if (users.some((u) => u.email === email)) {
          const error = new Error('duplicate key value violates unique constraint');
          error.code = '23505';
          throw error;
        }
        const user = {
          id: nextId++,
          name,
          email,
          role,
          password_hash: passwordHash,
          created_at: new Date('2026-12-01T00:00:00Z').toISOString(),
        };
        users.push(user);
        return {
          rows: [
            {
              id: user.id,
              name: user.name,
              email: user.email,
              role: user.role,
              created_at: user.created_at,
            },
          ],
          rowCount: 1,
        };
      }

      if (sql.includes('FROM users') && sql.includes('WHERE email = $1')) {
        const found = users.find((u) => u.email === params[0]);
        return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
      }

      if (sql.includes('FROM users') && sql.includes('WHERE id = $1')) {
        const found = users.find((u) => u.id === params[0]);
        return {
          rows: found
            ? [
                {
                  id: found.id,
                  name: found.name,
                  email: found.email,
                  created_at: found.created_at,
                },
              ]
            : [],
          rowCount: found ? 1 : 0,
        };
      }

      throw new Error(`Unexpected SQL query in fake DB: ${sql}`);
    },
  };
}

describe('Auth API', () => {
  let db;
  let app;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key-for-sweety';
    db = createFakeAuthDb();
    app = createApp({ db });
  });

  it('registers a new user with a bcrypt-hashed password and returns a JWT', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Priya Sharma',
      email: 'Priya@Example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toMatchObject({
      id: 1,
      name: 'Priya Sharma',
      email: 'priya@example.com',
    });
    expect(res.body.user.password_hash).toBeUndefined();

    expect(db.users[0].password_hash).not.toBe('Password123');
    expect(await bcrypt.compare('Password123', db.users[0].password_hash)).toBe(true);
  });

  it('rejects duplicate email registration with 409', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Priya',
      email: 'priya@example.com',
      password: 'Password123',
    });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Priya Two',
      email: 'priya@example.com',
      password: 'Password456',
    });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already exists/i);
  });

  it('validates registration fields', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: '',
      email: 'not-an-email',
      password: '123',
    });

    expect(res.status).toBe(400);

    const shortPw = await request(app).post('/api/auth/register').send({
      name: 'Priya',
      email: 'priya@example.com',
      password: '123',
    });
    expect(shortPw.status).toBe(400);
    expect(shortPw.body.error).toMatch(/6 characters/i);
  });

  it('logs in an existing user and rejects wrong passwords', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Priya',
      email: 'priya@example.com',
      password: 'Password123',
    });

    const ok = await request(app).post('/api/auth/login').send({
      email: 'priya@example.com',
      password: 'Password123',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTruthy();

    const bad = await request(app).post('/api/auth/login').send({
      email: 'priya@example.com',
      password: 'WrongPassword',
    });
    expect(bad.status).toBe(401);
    expect(bad.body.error).toBe('Invalid email or password.');
  });

  it('protects /api/auth/me and returns current user for valid token', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'Priya',
      email: 'priya@example.com',
      password: 'Password123',
    });

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${registerRes.body.token}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('priya@example.com');

    const badToken = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.status).toBe(401);
  });
});
