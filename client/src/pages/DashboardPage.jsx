import { Calendar, Pencil, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { readingsApi, reportsApi } from '../api/client.js';
import { GlucoseChart } from '../components/GlucoseChart.jsx';
import { ReadingForm } from '../components/ReadingForm.jsx';
import { ReportCard } from '../components/ReportCard.jsx';
import {
  formatDisplayDate,
  getGlucoseStatus,
  getTodayDateString,
} from '../constants/slots.js';
import { useAuth } from '../context/AuthContext.jsx';

export function DashboardPage() {
  const { user } = useAuth();
  const [selectedDate, setSelectedDate] = useState(() => getTodayDateString());
  const [reports, setReports] = useState(null);
  const [editingReading, setEditingReading] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await reportsApi.get(selectedDate);
      setReports(data);
    } catch (err) {
      setError(err.message || 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  async function handleFormSubmit(payload) {
    setNotice('');
    if (editingReading) {
      await readingsApi.update(editingReading.id, payload);
      setEditingReading(null);
      setNotice('Reading updated.');
    } else {
      await readingsApi.create(payload);
      setNotice('Reading added.');
    }
    if (payload.date !== selectedDate) {
      setSelectedDate(payload.date);
    } else {
      await loadReports();
    }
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
      await loadReports();
    } catch (err) {
      setError(err.message || 'Unable to delete reading.');
    }
  }

  const dailyReadings = reports?.daily?.readings || [];
  const today = getTodayDateString();

  return (
    <div className="form-stack" style={{ gap: '1.25rem' }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">
            Hello, {user?.name?.split(' ')[0] || 'there'}
          </h1>
          <p className="page-subtitle">
            Your daily, month-to-date, and previous-month blood glucose overview.
          </p>
        </div>

        <div className="date-picker-bar">
          <label
            htmlFor="report-date"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.88rem',
              fontWeight: 600,
              color: 'var(--text-muted)',
            }}
          >
            <Calendar size={16} />
            <span>Report date</span>
          </label>
          <input
            id="report-date"
            type="date"
            className="field-input"
            style={{ width: 'auto' }}
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) {
                setSelectedDate(e.target.value);
                setEditingReading(null);
              }
            }}
          />
          {selectedDate !== today && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSelectedDate(today);
                setEditingReading(null);
              }}
            >
              Today
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="alert alert-success" role="status">
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
        </div>
      )}

      {loading && !reports ? (
        <div className="loading-state">Loading your reports…</div>
      ) : (
        <>
          <div className="reports-grid">
            <ReportCard report={reports?.daily} />
            <ReportCard report={reports?.monthToDate} />
            <ReportCard report={reports?.monthly} />
          </div>

          <div className="dashboard-split">
            <section className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    Readings for {reports?.daily?.rangeLabel || formatDisplayDate(selectedDate)}
                  </h2>
                  <p className="card-subtitle">
                    {dailyReadings.length} of 4 daily slots recorded
                  </p>
                </div>
              </div>

              {dailyReadings.length === 0 ? (
                <div className="empty-state">
                  <p className="empty-state-title">No readings logged for this day</p>
                  <p className="empty-state-text">
                    Use the form alongside to record your Morning, Breakfast, Lunch, or Dinner reading.
                  </p>
                </div>
              ) : (
                <div className="reading-list">
                  {dailyReadings.map((reading) => {
                    const status = getGlucoseStatus(reading.value);
                    return (
                      <div key={reading.id} className="reading-row">
                        <div className="reading-row-main">
                          <span className={`badge badge-slot-${reading.slot}`}>
                            {reading.slotLabel}
                          </span>
                          <span className="reading-value">
                            {reading.value}{' '}
                            <span style={{ fontSize: '0.82rem', fontFamily: 'var(--font-sans)', fontWeight: 500, color: 'var(--text-muted)' }}>
                              mg/dl
                            </span>
                          </span>
                          <span className={`badge badge-range-${status.key}`}>
                            {status.label}
                          </span>
                        </div>

                        <div className="reading-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            aria-label={`Edit ${reading.slotLabel} reading`}
                            onClick={() => setEditingReading(reading)}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            aria-label={`Delete ${reading.slotLabel} reading`}
                            onClick={() => handleDelete(reading)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    {editingReading ? 'Edit reading' : 'Quick add reading'}
                  </h2>
                  <p className="card-subtitle">
                    {editingReading
                      ? `Updating ${editingReading.slotLabel} on ${formatDisplayDate(editingReading.date)}`
                      : `Log a reading for ${formatDisplayDate(selectedDate)}`}
                  </p>
                </div>
              </div>

              <ReadingForm
                initialDate={selectedDate <= today ? selectedDate : today}
                editingReading={editingReading}
                onSubmit={handleFormSubmit}
                onCancel={() => setEditingReading(null)}
              />
            </section>
          </div>

          <GlucoseChart
            monthToDate={reports?.monthToDate}
            monthly={reports?.monthly}
          />
        </>
      )}
    </div>
  );
}
