export const SLOTS = [
  { key: 'morning_fasting', label: 'Morning (fasting)', article: 'a' },
  { key: 'after_breakfast', label: 'After breakfast', article: 'an' },
  { key: 'after_lunch', label: 'After lunch', article: 'an' },
  { key: 'after_dinner', label: 'After dinner', article: 'an' },
];

export const SLOT_BY_KEY = Object.fromEntries(SLOTS.map((slot) => [slot.key, slot]));

export const MIN_GLUCOSE_VALUE = 40;
export const MAX_GLUCOSE_VALUE = 600;
export const MAX_READINGS_PER_DAY = 4;

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getSlotLabel(slotKey) {
  return SLOT_BY_KEY[slotKey]?.label ?? slotKey;
}

export function getTodayDateString(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDisplayDate(dateStr) {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  return `${day} ${MONTH_NAMES[month - 1]} ${year}`;
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '';
  const [, month, day] = dateStr.split('-').map(Number);
  return `${day} ${MONTH_NAMES[month - 1]}`;
}

export function getGlucoseStatus(value) {
  const num = Number(value);
  if (num < 70) return { key: 'low', label: 'Low' };
  if (num <= 140) return { key: 'good', label: 'In range' };
  if (num <= 180) return { key: 'elevated', label: 'Elevated' };
  return { key: 'high', label: 'High' };
}
