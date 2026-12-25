import { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDisplayDate, formatShortDate } from '../constants/slots.js';

function ChartTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid var(--border-strong)',
        borderRadius: '10px',
        padding: '0.65rem 0.85rem',
        boxShadow: 'var(--shadow-md)',
        fontSize: '0.86rem',
      }}
    >
      <div style={{ fontWeight: 700, color: 'var(--text)' }}>
        {formatDisplayDate(point.date)}
      </div>
      <div style={{ color: 'var(--text-muted)', marginTop: '0.12rem' }}>
        {point.slotLabel}
      </div>
      <div style={{ color: 'var(--primary)', fontWeight: 700, marginTop: '0.25rem' }}>
        {point.value} mg/dl
      </div>
    </div>
  );
}

export function GlucoseChart({ monthToDate, monthly }) {
  const [view, setView] = useState('monthToDate');

  const activeReport = view === 'monthToDate' ? monthToDate : monthly;
  const chartData = (activeReport?.readings || []).map((reading, index) => ({
    ...reading,
    index,
    label: formatShortDate(reading.date),
  }));

  return (
    <section className="card">
      <div className="card-header" style={{ flexWrap: 'wrap' }}>
        <div>
          <h2 className="card-title">Glucose trend</h2>
          <p className="card-subtitle">
            {activeReport?.rangeLabel || 'Monthly readings over time'} — dashed lines mark 70–140 mg/dl
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="Chart period">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'monthToDate'}
            className={view === 'monthToDate' ? 'active' : ''}
            onClick={() => setView('monthToDate')}
          >
            Month-to-date
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'monthly'}
            className={view === 'monthly' ? 'active' : ''}
            onClick={() => setView('monthly')}
          >
            Previous month
          </button>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="empty-state">
          <p className="empty-state-title">Nothing to chart yet</p>
          <p className="empty-state-text">
            Once you add readings in this period, your glucose line chart will appear here.
          </p>
        </div>
      ) : (
        <div className="chart-container">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 20, left: -12, bottom: 5 }}>
              <CartesianGrid stroke="#ece7dd" strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                tick={{ fill: '#5a6a67', fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: '#d3ccbe' }}
                minTickGap={22}
              />
              <YAxis
                domain={['auto', 'auto']}
                tick={{ fill: '#5a6a67', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <ReferenceLine y={70} stroke="#b91c1c" strokeDasharray="4 4" strokeOpacity={0.45} />
              <ReferenceLine y={140} stroke="#047857" strokeDasharray="4 4" strokeOpacity={0.55} />
              <Tooltip content={<ChartTooltip />} />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#1f6e6c"
                strokeWidth={2.4}
                dot={{ r: 3.5, fill: '#1f6e6c', strokeWidth: 0 }}
                activeDot={{ r: 6, fill: '#175755', stroke: '#eaf3f2', strokeWidth: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
