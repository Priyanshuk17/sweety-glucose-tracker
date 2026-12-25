import { AlertCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  MAX_GLUCOSE_VALUE,
  MIN_GLUCOSE_VALUE,
  SLOTS,
  getTodayDateString,
} from '../constants/slots.js';

function validateFormValues({ date, slot, value }) {
  const errors = {};
  const today = getTodayDateString();

  if (!date) {
    errors.date = 'Please select a date.';
  } else if (date > today) {
    errors.date = 'Date cannot be in the future.';
  }

  if (!slot || !SLOTS.some((item) => item.key === slot)) {
    errors.slot = 'Please select a valid time slot.';
  }

  const trimmedValue = String(value ?? '').trim();
  if (!trimmedValue) {
    errors.value = 'Please enter a glucose value.';
  } else if (!/^-?\d+$/.test(trimmedValue)) {
    errors.value = 'Value must be between 40 and 600 mg/dl.';
  } else {
    const numeric = Number(trimmedValue);
    if (numeric < MIN_GLUCOSE_VALUE || numeric > MAX_GLUCOSE_VALUE) {
      errors.value = 'Value must be between 40 and 600 mg/dl.';
    }
  }

  return errors;
}

export function ReadingForm({
  initialDate,
  editingReading = null,
  onSubmit,
  onCancel,
}) {
  const defaultDate = initialDate || getTodayDateString();
  const [date, setDate] = useState(editingReading?.date || defaultDate);
  const [slot, setSlot] = useState(editingReading?.slot || SLOTS[0].key);
  const [value, setValue] = useState(
    editingReading?.value !== undefined ? String(editingReading.value) : ''
  );
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (editingReading) {
      setDate(editingReading.date);
      setSlot(editingReading.slot);
      setValue(String(editingReading.value));
      setFieldErrors({});
      setFormError('');
    } else if (initialDate) {
      setDate(initialDate);
    }
  }, [editingReading, initialDate]);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');

    const validationErrors = validateFormValues({ date, slot, value });
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        date,
        slot,
        value: Number(value.trim()),
      });
      if (!editingReading) {
        setValue('');
      }
      setFieldErrors({});
    } catch (err) {
      if (err?.errors && Object.keys(err.errors).length > 0) {
        setFieldErrors(err.errors);
      }
      setFormError(err?.message || 'Unable to save reading. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const isEditing = Boolean(editingReading);

  return (
    <form className="form-stack" onSubmit={handleSubmit} noValidate>
      {formError && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{formError}</span>
        </div>
      )}

      <div className="form-grid">
        <div className="field">
          <label htmlFor="reading-date" className="field-label">
            Date
          </label>
          <input
            id="reading-date"
            name="date"
            type="date"
            max={getTodayDateString()}
            className={`field-input${fieldErrors.date ? ' has-error' : ''}`}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              if (fieldErrors.date) {
                setFieldErrors((prev) => ({ ...prev, date: undefined }));
              }
            }}
          />
          {fieldErrors.date && (
            <span className="field-error" role="alert">
              {fieldErrors.date}
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor="reading-slot" className="field-label">
            Time slot
          </label>
          <select
            id="reading-slot"
            name="slot"
            className={`field-select${fieldErrors.slot ? ' has-error' : ''}`}
            value={slot}
            onChange={(e) => {
              setSlot(e.target.value);
              if (fieldErrors.slot) {
                setFieldErrors((prev) => ({ ...prev, slot: undefined }));
              }
            }}
          >
            {SLOTS.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
          {fieldErrors.slot && (
            <span className="field-error" role="alert">
              {fieldErrors.slot}
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor="reading-value" className="field-label">
            Glucose (mg/dl)
          </label>
          <input
            id="reading-value"
            name="value"
            type="text"
            inputMode="numeric"
            placeholder="e.g. 112"
            className={`field-input${fieldErrors.value ? ' has-error' : ''}`}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (fieldErrors.value) {
                setFieldErrors((prev) => ({ ...prev, value: undefined }));
              }
            }}
          />
          {fieldErrors.value ? (
            <span className="field-error" role="alert">
              {fieldErrors.value}
            </span>
          ) : (
            <span className="field-hint">Whole number between 40 and 600</span>
          )}
        </div>
      </div>

      <div className="form-actions">
        {isEditing && onCancel && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={submitting}
          >
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting
            ? isEditing
              ? 'Saving…'
              : 'Adding…'
            : isEditing
              ? 'Save changes'
              : 'Add reading'}
        </button>
      </div>
    </form>
  );
}
