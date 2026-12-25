export const SLOTS = [
  { key: 'morning_fasting', label: 'Morning (fasting)', article: 'a', order: 1 },
  { key: 'after_breakfast', label: 'After breakfast', article: 'an', order: 2 },
  { key: 'after_lunch', label: 'After lunch', article: 'an', order: 3 },
  { key: 'after_dinner', label: 'After dinner', article: 'an', order: 4 },
];

export const SLOT_KEYS = SLOTS.map((slot) => slot.key);

export const SLOT_BY_KEY = Object.fromEntries(SLOTS.map((slot) => [slot.key, slot]));

export const MAX_READINGS_PER_DAY = 4;
export const MIN_GLUCOSE_VALUE = 40;
export const MAX_GLUCOSE_VALUE = 600;

export function getSlotLabel(slotKey) {
  return SLOT_BY_KEY[slotKey]?.label ?? slotKey;
}

export function getSlotOrder(slotKey) {
  return SLOT_BY_KEY[slotKey]?.order ?? 99;
}

export function getDuplicateSlotMessage(slotKey) {
  const slot = SLOT_BY_KEY[slotKey];
  if (!slot) {
    return 'You already have a reading for this slot on this date.';
  }
  return `You already have ${slot.article} ${slot.label} reading for this date.`;
}
