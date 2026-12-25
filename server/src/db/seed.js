import 'dotenv/config';
import bcrypt from 'bcrypt';
import { pool } from './pool.js';
import { SLOTS } from '../constants/slots.js';
import {
  formatLocalDate,
  getDaysInMonth,
  getPreviousMonthRange,
  getTodayDateString,
  pad2,
} from '../utils/dates.js';

const DEMO_USER = {
  name: 'Priya Sharma',
  email: 'demo@sweety.app',
  password: process.env.DEMO_USER_PASSWORD || 'Sweety123!',
};

const DEMO_DOCTOR = {
  name: 'Dr. Mehta',
  email: 'doctor@sweety.app',
  password: process.env.DEMO_DOCTOR_PASSWORD || 'Doctor123!',
};

function generateRealisticValue(dayIndex, slotIndex) {
  // Deterministic wave so repeated seeds produce consistent, readable charts
  const baseBySlot = [98, 146, 138, 142];
  const wave = Math.round(Math.sin(dayIndex * 0.7 + slotIndex * 1.1) * 18);
  const bump = dayIndex % 9 === 0 && slotIndex === 1 ? 32 : 0;
  const dip = dayIndex % 11 === 4 && slotIndex === 0 ? -16 : 0;
  const raw = baseBySlot[slotIndex] + wave + bump + dip;
  return Math.max(68, Math.min(245, raw));
}

function buildSampleReadings(todayStr) {
  const readings = [];
  const { startDate: prevStart } = getPreviousMonthRange(todayStr);
  const [prevYear, prevMonth] = prevStart.split('-').map(Number);
  const prevDays = getDaysInMonth(prevYear, prevMonth);

  for (let day = 1; day <= prevDays; day += 1) {
    const dateStr = `${prevYear}-${pad2(prevMonth)}-${pad2(day)}`;
    // Occasionally leave 1 slot empty so daily counts look natural (3-4 readings/day)
    const skipDinner = day % 6 === 0;
    SLOTS.forEach((slot, slotIndex) => {
      if (skipDinner && slot.key === 'after_dinner') return;
      readings.push({
        date: dateStr,
        slot: slot.key,
        value: generateRealisticValue(day, slotIndex),
      });
    });
  }

  const [currYear, currMonth, currDay] = todayStr.split('-').map(Number);
  for (let day = 1; day <= currDay; day += 1) {
    const dateStr = `${currYear}-${pad2(currMonth)}-${pad2(day)}`;
    const isToday = day === currDay;
    const skipSlotKey = isToday
      ? 'after_dinner'
      : day % 5 === 0
        ? 'after_lunch'
        : null;

    SLOTS.forEach((slot, slotIndex) => {
      if (skipSlotKey && slot.key === skipSlotKey) return;
      readings.push({
        date: dateStr,
        slot: slot.key,
        value: generateRealisticValue(day + prevDays, slotIndex),
      });
    });
  }

  return readings;
}

async function seed() {
  const todayStr = getTodayDateString(new Date());
  const passwordHash = await bcrypt.hash(DEMO_USER.password, 10);
  const doctorHash = await bcrypt.hash(DEMO_DOCTOR.password, 10);

  try {
    const userResult = await pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'patient')
       ON CONFLICT (email)
       DO UPDATE SET name = EXCLUDED.name, role = 'patient'
       RETURNING id, email`,
      [DEMO_USER.name, DEMO_USER.email.toLowerCase(), passwordHash]
    );
    const user = userResult.rows[0];

    const doctorResult = await pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'doctor')
       ON CONFLICT (email)
       DO UPDATE SET name = EXCLUDED.name, role = 'doctor'
       RETURNING id, email`,
      [DEMO_DOCTOR.name, DEMO_DOCTOR.email.toLowerCase(), doctorHash]
    );
    const doctor = doctorResult.rows[0];

    await pool.query(
      `INSERT INTO doctor_patients (doctor_id, patient_id)
       VALUES ($1, $2)
       ON CONFLICT (doctor_id, patient_id) DO NOTHING`,
      [doctor.id, user.id]
    );

    const sampleReadings = buildSampleReadings(todayStr);
    let insertedCount = 0;

    for (const reading of sampleReadings) {
      const result = await pool.query(
        `INSERT INTO readings (user_id, reading_date, slot, value)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, reading_date, slot) DO NOTHING`,
        [user.id, reading.date, reading.slot, reading.value]
      );
      insertedCount += result.rowCount;
    }

    console.log(
      `Seed complete for ${user.email} (${formatLocalDate(new Date())}): ${insertedCount} new readings added (${sampleReadings.length} total template rows). Assigned to ${doctor.email}.`
    );
  } finally {
    await pool.end();
  }
}

seed().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
