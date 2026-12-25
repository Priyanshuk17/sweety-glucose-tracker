import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { signToken } from '../src/utils/jwt.js';

function createFakeDoctorDb() {
  const users = [
    { id: 1, name: 'Dr. Mehta', email: 'doctor@sweety.app', role: 'doctor' },
    { id: 2, name: 'Dr. Rao', email: 'rao@sweety.app', role: 'doctor' },
    { id: 10, name: 'Priya Sharma', email: 'priya@sweety.app', role: 'patient' },
    { id: 11, name: 'Aarav Patel', email: 'aarav@sweety.app', role: 'patient' },
  ];
  const assignments = [{ doctor_id: 1, patient_id: 10, assigned_at: '2026-12-01T00:00:00Z' }];
  const readings = [
    { id: 1, user_id: 10, reading_date: '2026-12-25', slot: 'morning_fasting', value: 108 },
    { id: 2, user_id: 11, reading_date: '2026-12-25', slot: 'morning_fasting', value: 165 },
  ];

  return {
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.includes('FROM doctor_patients dp INNER JOIN users u')) {
        const [doctorId] = params;
        const rows = assignments
          .filter((a) => a.doctor_id === doctorId)
          .map((a) => {
            const patient = users.find((u) => u.id === a.patient_id);
            const patientReadings = readings.filter((r) => r.user_id === patient.id);
            const latestDate = patientReadings
              .map((r) => r.reading_date)
              .sort()
              .pop() || null;
            return {
              id: patient.id,
              name: patient.name,
              email: patient.email,
              assigned_at: a.assigned_at,
              readings_count: patientReadings.length,
              latest_date: latestDate,
            };
          });
        return { rows, rowCount: rows.length };
      }

      if (normalized.startsWith('SELECT id, name, email, role FROM users WHERE email = $1')) {
        const found = users.find((u) => u.email === params[0]);
        return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
      }

      if (normalized.startsWith('INSERT INTO doctor_patients')) {
        const [doctorId, patientId] = params;
        if (assignments.some((a) => a.doctor_id === doctorId && a.patient_id === patientId)) {
          return { rows: [], rowCount: 0 };
        }
        const entry = {
          doctor_id: doctorId,
          patient_id: patientId,
          assigned_at: '2026-12-25T10:00:00Z',
        };
        assignments.push(entry);
        return { rows: [{ assigned_at: entry.assigned_at }], rowCount: 1 };
      }

      if (normalized.startsWith('SELECT 1 FROM doctor_patients')) {
        const [doctorId, patientId] = params;
        const ok = assignments.some(
          (a) => a.doctor_id === doctorId && a.patient_id === patientId
        );
        return { rows: ok ? [{ '?column?': 1 }] : [], rowCount: ok ? 1 : 0 };
      }

      if (normalized.includes('reading_date >= $2 AND reading_date <= $3')) {
        const [userId, start, end] = params;
        const rows = readings
          .filter(
            (r) => r.user_id === userId && r.reading_date >= start && r.reading_date <= end
          )
          .map((r) => ({ id: r.id, date: r.reading_date, slot: r.slot, value: r.value }));
        return { rows, rowCount: rows.length };
      }

      throw new Error(`Unexpected SQL: ${normalized}`);
    },
  };
}

describe('Doctor role API', () => {
  let app;
  let doctorToken;
  let patientToken;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key-for-sweety';
    app = createApp({
      db: createFakeDoctorDb(),
      reportCache: { isEnabled: () => false },
    });
    doctorToken = signToken({
      id: 1,
      email: 'doctor@sweety.app',
      name: 'Dr. Mehta',
      role: 'doctor',
    });
    patientToken = signToken({
      id: 10,
      email: 'priya@sweety.app',
      name: 'Priya Sharma',
      role: 'patient',
    });
  });

  it('blocks patient accounts from doctor endpoints with 403', async () => {
    const res = await request(app)
      .get('/api/doctor/patients')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(403);
  });

  it('lists only patients assigned to the authenticated doctor', async () => {
    const res = await request(app)
      .get('/api/doctor/patients')
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(res.status).toBe(200);
    expect(res.body.patients).toHaveLength(1);
    expect(res.body.patients[0]).toMatchObject({
      id: 10,
      email: 'priya@sweety.app',
      readingsCount: 1,
      latestDate: '2026-12-25',
    });
  });

  it('allows viewing assigned patient reports and blocks unassigned patients', async () => {
    const ok = await request(app)
      .get('/api/doctor/patients/10/reports?date=2026-12-25')
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.daily.highest).toBe(108);

    const denied = await request(app)
      .get('/api/doctor/patients/11/reports?date=2026-12-25')
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(denied.status).toBe(403);
    expect(denied.body.error).toBe('This patient is not assigned to you.');
  });

  it('assigns an existing patient by email and rejects duplicates or doctor accounts', async () => {
    const assigned = await request(app)
      .post('/api/doctor/patients')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ email: 'aarav@sweety.app' });
    expect(assigned.status).toBe(201);
    expect(assigned.body.patient.email).toBe('aarav@sweety.app');

    const dup = await request(app)
      .post('/api/doctor/patients')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ email: 'aarav@sweety.app' });
    expect(dup.status).toBe(409);

    const doctorTarget = await request(app)
      .post('/api/doctor/patients')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ email: 'rao@sweety.app' });
    expect(doctorTarget.status).toBe(400);
  });
});
