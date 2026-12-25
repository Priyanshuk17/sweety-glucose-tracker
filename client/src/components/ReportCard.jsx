export function ReportCard({ report }) {
  if (!report) return null;

  const isEmpty = report.count === 0;

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">{report.title}</h2>
          <p className="card-subtitle">{report.rangeLabel}</p>
        </div>
        <span className="badge badge-range-good" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
          {report.count} reading{report.count === 1 ? '' : 's'}
        </span>
      </div>

      {isEmpty ? (
        <div className="empty-state" style={{ padding: '1.35rem 0.9rem' }}>
          <p className="empty-state-title">No readings yet</p>
          <p className="empty-state-text">
            No glucose entries were recorded for {report.rangeLabel}.
          </p>
        </div>
      ) : (
        <div className="stat-grid">
          <div className="stat-tile">
            <div className="stat-label">Highest</div>
            <div className="stat-value">
              {report.highest}
              <span className="stat-unit">mg/dl</span>
            </div>
          </div>

          <div className="stat-tile">
            <div className="stat-label">Lowest</div>
            <div className="stat-value">
              {report.lowest}
              <span className="stat-unit">mg/dl</span>
            </div>
          </div>

          <div className="stat-tile">
            <div className="stat-label">Average</div>
            <div className="stat-value">
              {Number(report.average).toFixed(1)}
              <span className="stat-unit">mg/dl</span>
            </div>
          </div>

          <div className="stat-tile">
            <div className="stat-label">Readings</div>
            <div className="stat-value">{report.count}</div>
          </div>
        </div>
      )}
    </section>
  );
}
