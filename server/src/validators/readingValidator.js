import {
  MAX_GLUCOSE_VALUE,
  MIN_GLUCOSE_VALUE,
  SLOT_KEYS,
} from '../constants/slots.js';
import { getTodayDateString, isValidDateString } from '../utils/dates.js';

export function validateReadingInput(body, { today = getTodayDateString() } = {}) {
  const errors = {};

  const date = typeof body?.date === 'string' ? body.date.trim() : '';
  if (!date) {
    errors.date = 'Please select a date.';
  } else if (!isValidDateString(date)) {
    errors.date = 'Please enter a valid date in YYYY-MM-DD format.';
  } else if (date > today) {
    errors.date = 'Date cannot be in the future.';
  }

  const slot = typeof body?.slot === 'string' ? body.slot.trim() : '';
  if (!slot || !SLOT_KEYS.includes(slot)) {
    errors.slot = 'Please select a valid time slot.';
  }

  const rawValue = body?.value;
  let parsedValue = null;

  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    errors.value = 'Please enter a glucose value.';
  } else {
    const strValue = String(rawValue).trim();
    const isWholeNumber = /^-?\d+$/.test(strValue);
    const numericValue = Number(strValue);

    if (
      !isWholeNumber ||
      !Number.isInteger(numericValue) ||
      numericValue < MIN_GLUCOSE_VALUE ||
      numericValue > MAX_GLUCOSE_VALUE
    ) {
      errors.value = 'Value must be between 40 and 600 mg/dl.';
    } else {
      parsedValue = numericValue;
    }
  }

  const firstError = errors.value || errors.date || errors.slot || null;

  return {
    isValid: Object.keys(errors).length === 0,
    error: firstError,
    errors,
    data: {
      date,
      slot,
      value: parsedValue,
    },
  };
}
