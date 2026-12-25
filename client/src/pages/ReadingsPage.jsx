import { ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { readingsApi } from '../api/client.js';
import { ReadingForm } from '../components/ReadingForm.jsx';
import {
  SLOTS,
  formatDisplayDate,
  getGlucoseStatus,
  getTodayDateString,
} from '../constants/slots.js';

const PAGE_SIZE = 20;

export function ReadingsPage() {
  const [readings, setReadings] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
    hasNext: false,
    hasPrev: false,
  });
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ from: '', to: '', slot: '' });
  const [editingReading, setEditingReading] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadReadings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await readingsApi.list({
        page,
        limit: PAGE_SIZE,
        from: filters.from,
        to: filters.to,
        slot: filters.slot,
      });
      setReadings(data.readings);
      setPagination(data.pagination);
    } catch (err) {
      setError(err.message || 'Unable to load readings.');
    } finally {
      setLoading(false);
    }
  }, [page, filters]);

  useEffect(() => {
    loadReadings();
  }, [loadReadings]);

  async function handleFormSubmit(payload) {
    setNotice('');
    if (editingReading) {
      await readingsApi.update(editingReading.id, payload);
      setEditingReading(null);
      setNotice('Reading updated.');
    } else {
      await readingsApi.create(payload);
      setNotice('Reading added.');
      if (page !== 1) {
        setPage(1);
        return;
      }
    }
    await loadReadings();
  }

  async function handleDelete(reading) {
    const confirmed = window.confirm(
      `Delete ${reading.slotLabel} reading (${reading.value} mg/dl) on ${formatDisplayDate(reading.date)}?`
    );
    if (!confirmed) return;

    setNotice('');
    setError('');
    try {
      await readingsApi.remove(reading.id);
      if (editingReading?.id === reading.id) {
        setEditingReading(null);
      }
      setNotice('Reading deleted.');
      await loadReadings();
    } catch (err) {
      setError(err.message || 'Unable to delete reading.');
    }
  }

  function handleFilterChange(field, value) {
    setPage(1);
    setFilters((prev) => ({ ...prev, [field]: value }));
  }

  function handleResetFilters() {
    setPage(1);
    setFilters({ from: '', to: '', slot: '' });
  }

  const startItem = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(pagination.page * pagination.limit, pagination.total);

  return (
    <div className="form-stack" style={{ gap: '1.25rem' }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Readings</h1>
          <p className="page-subtitle">
            Log up to 4 readings per day and review your complete history.
          </p>
        </div>
      </div>

      {notice && (
        <div className="alert alert-success" role="status">
          <span>{notice}</span>
        </div>
      )}

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              {editingReading ? 'Edit reading' : 'Add a reading'}
            </h2>
            <p className="card-subtitle">
              {editingReading
                ? `Updating ${editingReading.slotLabel} for ${formatDisplayDate(editingReading.date)}`
                : 'One reading per slot per day (Morning, Breakfast, Lunch, Dinner).'}
            </p>
          </div>
        </div>

        <ReadingForm
          initialDate={getTodayDateString()}
          editingReading={editingReading}
          onSubmit={handleFormSubmit}
          onCancel={() => setEditingReading(null)}
        />
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Reading history</h2>
            <p className="card-subtitle">
              {pagination.total} total reading{pagination.total === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <div className="filters-bar">
          <div className="field">
            <label htmlFor="filter-from" className="field-label">
              From date
            </label>
            <input
              id="filter-from"
              type="date"
              className="field-input"
              value={filters.from}
              onChange={(e) => handleFilterChange('from', e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="filter-to" className="field-label">
              To date
            </label>
            <input
              id="filter-to"
              type="date"
              className="field-input"
              value={filters.to}
              onChange={(e) => handleFilterChange('to', e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="filter-slot" className="field-label">
              Slot
            </label>
            <select
              id="filter-slot"
              className="field-select"
              value={filters.slot}
              onChange={(e) => handleFilterChange('slot', e.target.value)}
            >
              <option value="">All slots</option>
              {SLOTS.map((slot) => (
                <option key={slot.key} value={slot.key}>
                  {slot.label}
                </option>
              ))}
            </select>
          </div>

          <button type="button" className="btn btn-secondary" onClick={handleResetFilters}>
            Clear filters
          </button>
        </div>

        {error && (
          <div className="alert alert-error" role="alert" style={{ marginBottom: '1rem' }}>
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="loading-state">Loading readings…</div>
        ) : readings.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-title">No readings found</p>
            <p className="empty-state-text">
              Add your first reading above or adjust your date and slot filters.
            </p>
          </div>
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Time slot</th>
                    <th>Glucose</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {readings.map((reading) => {
                    const status = getGlucoseStatus(reading.value);
                    return (
                      <tr key={reading.id}>
                        <td>{formatDisplayDate(reading.date)}</td>
                        <td>
                          <span className={`badge badge-slot-${reading.slot}`}>
                            {reading.slotLabel}
                          </span>
                        </td>
                        <td>
                          <strong>{reading.value}</strong>{' '}
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                            mg/dl
                          </span>
                        </td>
                        <td>
                          <span className={`badge badge-range-${status.key}`}>
                            {status.label}
                          </span>
                        </td>
                        <td>
                          <div className="reading-actions" style={{ justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              aria-label={`Edit ${reading.slotLabel} reading on ${reading.date}`}
                              onClick={() => {
                                setEditingReading(reading);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              aria-label={`Delete ${reading.slotLabel} reading on ${reading.date}`}
                              onClick={() => handleDelete(reading)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="pagination-bar">
              <span>
                Showing {startItem}–{endItem} of {pagination.total} readings
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!pagination.hasPrev}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={15} />
                  <span>Previous</span>
                </button>
                <span style={{ fontWeight: 600 }}>
                  Page {pagination.page} of {pagination.totalPages || 1}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!pagination.hasNext}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <span>Next</span>
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
