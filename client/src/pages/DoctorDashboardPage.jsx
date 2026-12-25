import { AlertCircle, Calendar, UserPlus, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { doctorApi } from '../api/client.js';
import { GlucoseChart } from '../components/GlucoseChart.jsx';
import { ReportCard } from '../components/ReportCard.jsx';
import {
  formatDisplayDate,
  getGlucoseStatus,
  getTodayDateString,
} from '../constants/slots.js';
import { useAuth } from '../context/AuthContext.jsx';

export function DoctorDashboardPage() {
  const { user } = useAuth();
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [selectedDate, setSelectedDate] = useState(() => getTodayDateString());
  const [reports, setReports] = useState(null);
  const [assignEmail, setAssignEmail] = useState('');
  const [assignMessage, setAssignMessage] = useState('');
  const [assignError, setAssignError] = useState('');
  const [loadingPatients, setLoadingPatients] = useState(true);
  const [loadingReports, setLoadingReports] = useState(false);
  const [error, setError] = useState('');

  const loadPatients = useCallback(async () => {
    setLoadingPatients(true);
    setError('');
    try {
      const data = await doctorApi.listPatients();
      setPatients(data.patients);
      setSelectedPatientId((current) => {
        if (current && data.patients.some((p) => p.id === current)) {
          return current;
        }
        return data.patients[0]?.id ?? null;
      });
    } catch (err) {
      setError(err.message || 'Unable to load assigned patients.');
    } finally {
      setLoadingPatients(false);
    }
  }, []);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  const loadReports = useCallback(async () => {
    if (!selectedPatientId) {
      setReports(null);
      return;
    }
    setLoadingReports(true);
    setError('');
    try {
      const data = await doctorApi.getPatientReports(selectedPatientId, selectedDate);
      setReports(data);
    } catch (err) {
      setError(err.message || 'Unable to load patient reports.');
    } finally {
      setLoadingReports(false);
    }
  }, [selectedPatientId, selectedDate]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  async function handleAssign(event) {
    event.preventDefault();
    setAssignError('');
    setAssignMessage('');
    const email = assignEmail.trim();
    if (!email) {
      setAssignError('Please enter a patient email address.');
      return;
    }

    try {
      const data = await doctorApi.assignPatient(email);
      setAssignMessage(`Assigned ${data.patient.name} (${data.patient.email}).`);
      setAssignEmail('');
      await loadPatients();
      setSelectedPatientId(data.patient.id);
    } catch (err) {
      setAssignError(err.message || 'Unable to assign patient.');
    }
  }

  const selectedPatient = patients.find((p) => p.id === selectedPatientId) || null;
  const dailyReadings = reports?.daily?.readings || [];
  const today = getTodayDateString();

  return (
    <div className="form-stack" style={{ gap: '1.25rem' }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Doctor Portal</h1>
          <p className="page-subtitle">
            Welcome, {user?.name}. Review glucose reports for patients assigned to you.
          </p>
        </div>

        <div className="date-picker-bar">
          <label
            htmlFor="doctor-report-date"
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
            id="doctor-report-date"
            type="date"
            className="field-input"
            style={{ width: 'auto' }}
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) setSelectedDate(e.target.value);
            }}
          />
          {selectedDate !== today && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelectedDate(today)}
            >
              Today
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error}</span>
        </div>
      )}

      <div className="doctor-grid">
        <aside className="form-stack" style={{ gap: '1rem' }}>
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Users size={18} />
                  <span>Assigned patients</span>
                </h2>
                <p className="card-subtitle">
                  {patients.length} patient{patients.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            {loadingPatients ? (
              <div className="loading-state" style={{ padding: '1rem' }}>
                Loading patients…
              </div>
            ) : patients.length === 0 ? (
              <div className="empty-state" style={{ padding: '1.2rem 0.85rem' }}>
                <p className="empty-state-title">No patients assigned</p>
                <p className="empty-state-text">Assign a patient account below by email.</p>
              </div>
            ) : (
              <div className="patient-list">
                {patients.map((patient) => (
                  <button
                    key={patient.id}
                    type="button"
                    className={`patient-card${patient.id === selectedPatientId ? ' active' : ''}`}
                    onClick={() => setSelectedPatientId(patient.id)}
                  >
                    <div className="patient-card-name">{patient.name}</div>
                    <div className="patient-card-email">{patient.email}</div>
                    <div className="patient-card-meta">
                      {patient.readingsCount} reading{patient.readingsCount === 1 ? '' : 's'}
                      {patient.latestDate ? ` · Last: ${formatDisplayDate(patient.latestDate)}` : ''}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <UserPlus size={17} />
                  <span>Assign patient</span>
                </h2>
                <p className="card-subtitle">Link an existing patient by email</p>
              </div>
            </div>

            <form className="form-stack" onSubmit={handleAssign} noValidate>
              {assignError && (
                <div className="alert alert-error" role="alert">
                  <span>{assignError}</span>
                </div>
              )}
              {assignMessage && (
                <div className="alert alert-success" role="status">
                  <span>{assignMessage}</span>
                </div>
              )}
              <div className="field">
                <label htmlFor="assign-patient-email" className="field-label">
                  Patient email
                </label>
                <input
                  id="assign-patient-email"
                  type="email"
                  className="field-input"
                  placeholder="patient@example.com"
                  value={assignEmail}
                  onChange={(e) => setAssignEmail(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                Assign to me
              </button>
            </form>
          </section>
        </aside>

        <div className="form-stack" style={{ gap: '1.15rem' }}>
          {!selectedPatient ? (
            <div className="card">
              <div className="empty-state">
                <p className="empty-state-title">Select a patient</p>
                <p className="empty-state-text">
                  Choose an assigned patient on the left to inspect their glucose reports and trends.
                </p>
              </div>
            </div>
          ) : loadingReports && !reports ? (
            <div className="card">
              <div className="loading-state">Loading reports for {selectedPatient.name}…</div>
            </div>
          ) : (
            <>
              <div className="card" style={{ padding: '1rem 1.35rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <h2 style={{ fontSize: '1.3rem' }}>{selectedPatient.name}</h2>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                      {selectedPatient.email} · Read-only physician view
                    </p>
                  </div>
                  <span className="badge" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                    {selectedPatient.readingsCount} total readings
                  </span>
                </div>
              </div>

              <div className="reports-grid">
                <ReportCard report={reports?.daily} />
                <ReportCard report={reports?.monthToDate} />
                <ReportCard report={reports?.monthly} />
              </div>

              <section className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">
                      Daily readings — {reports?.daily?.rangeLabel || formatDisplayDate(selectedDate)}
                    </h2>
                    <p className="card-subtitle">
                      {dailyReadings.length} of 4 slots logged by patient
                    </p>
                  </div>
                </div>

                {dailyReadings.length === 0 ? (
                  <div className="empty-state">
                    <p className="empty-state-title">No readings logged</p>
                    <p className="empty-state-text">
                      {selectedPatient.name} has not recorded any readings for this date.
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
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <GlucoseChart
                monthToDate={reports?.monthToDate}
                monthly={reports?.monthly}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
