import { getTodayDateString, isValidDateString } from '../utils/dates.js';
import { getReportsWithCache } from './reportsController.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parsePatientId(raw) {
  if (!/^\d+$/.test(String(raw))) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function listAssignedPatients(req, res) {
  const db = req.app.locals.db;
  const result = await db.query(
    `SELECT
       u.id,
       u.name,
       u.email,
       dp.assigned_at,
       COUNT(r.id)::int AS readings_count,
       TO_CHAR(MAX(r.reading_date), 'YYYY-MM-DD') AS latest_date
     FROM doctor_patients dp
     INNER JOIN users u ON u.id = dp.patient_id
     LEFT JOIN readings r ON r.user_id = u.id
     WHERE dp.doctor_id = $1
     GROUP BY u.id, u.name, u.email, dp.assigned_at
     ORDER BY u.name ASC`,
    [req.user.id]
  );

  res.json({
    patients: result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      assignedAt: row.assigned_at,
      readingsCount: Number(row.readings_count ?? 0),
      latestDate: row.latest_date || null,
    })),
  });
}

export async function assignPatientByEmail(req, res) {
  const db = req.app.locals.db;
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

  if (!email || !EMAIL_PATTERN.test(email)) {
    res.status(400).json({ error: 'Please enter a valid patient email address.' });
    return;
  }

  const userResult = await db.query(
    `SELECT id, name, email, role FROM users WHERE email = $1`,
    [email]
  );

  if (userResult.rows.length === 0) {
    res.status(404).json({ error: 'No patient account found with this email.' });
    return;
  }

  const patient = userResult.rows[0];
  if (patient.role !== 'patient') {
    res.status(400).json({ error: 'Only patient accounts can be assigned to a doctor.' });
    return;
  }

  const insertResult = await db.query(
    `INSERT INTO doctor_patients (doctor_id, patient_id)
     VALUES ($1, $2)
     ON CONFLICT (doctor_id, patient_id) DO NOTHING
     RETURNING assigned_at`,
    [req.user.id, patient.id]
  );

  if (insertResult.rowCount === 0) {
    res.status(409).json({ error: 'This patient is already assigned to you.' });
    return;
  }

  res.status(201).json({
    patient: {
      id: patient.id,
      name: patient.name,
      email: patient.email,
      assignedAt: insertResult.rows[0].assigned_at,
    },
  });
}

export async function getPatientReports(req, res) {
  const db = req.app.locals.db;
  const patientId = parsePatientId(req.params.patientId);
  if (!patientId) {
    res.status(400).json({ error: 'Invalid patient ID.' });
    return;
  }

  const selectedDate = req.query.date ? String(req.query.date).trim() : getTodayDateString();
  if (!isValidDateString(selectedDate)) {
    res.status(400).json({ error: 'Please provide a valid date in YYYY-MM-DD format.' });
    return;
  }

  const assignment = await db.query(
    `SELECT 1 FROM doctor_patients WHERE doctor_id = $1 AND patient_id = $2 LIMIT 1`,
    [req.user.id, patientId]
  );

  if (assignment.rows.length === 0) {
    res.status(403).json({ error: 'This patient is not assigned to you.' });
    return;
  }

  await getReportsWithCache(req, res, patientId, selectedDate);
}
