import bcrypt from 'bcrypt';
import { signToken } from '../utils/jwt.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_ROLES = ['patient', 'doctor'];
const SALT_ROUNDS = 10;

function serializeUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role || 'patient',
    createdAt: row.created_at,
  };
}

export async function register(req, res) {
  const db = req.app.locals.db;
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const role =
    typeof req.body?.role === 'string' && req.body.role.trim()
      ? req.body.role.trim().toLowerCase()
      : 'patient';

  if (!name) {
    res.status(400).json({ error: 'Please enter your name.' });
    return;
  }
  if (!email || !EMAIL_PATTERN.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    return;
  }
  if (!ALLOWED_ROLES.includes(role)) {
    res.status(400).json({ error: 'Invalid account role. Choose patient or doctor.' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  try {
    const result = await db.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, created_at`,
      [name, email, passwordHash, role]
    );

    const user = serializeUser(result.rows[0]);
    const token = signToken(user);

    res.status(201).json({ token, user });
  } catch (error) {
    if (error.code === '23505') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    throw error;
  }
}

export async function login(req, res) {
  const db = req.app.locals.db;
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Please enter both email and password.' });
    return;
  }

  const result = await db.query(
    `SELECT id, name, email, role, password_hash, created_at
     FROM users
     WHERE email = $1`,
    [email]
  );

  const row = result.rows[0];
  if (!row) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const isMatch = await bcrypt.compare(password, row.password_hash);
  if (!isMatch) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const user = serializeUser(row);
  const token = signToken(user);

  res.json({ token, user });
}

export async function getMe(req, res) {
  const db = req.app.locals.db;
  const result = await db.query(
    `SELECT id, name, email, role, created_at
     FROM users
     WHERE id = $1`,
    [req.user.id]
  );

  const row = result.rows[0];
  if (!row) {
    res.status(401).json({ error: 'User account not found.' });
    return;
  }

  res.json({ user: serializeUser(row) });
}
