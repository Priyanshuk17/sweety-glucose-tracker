import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { createReportCache } from './cache/reportCache.js';
import { pool } from './db/pool.js';
import { enqueueDailyReminderJob } from './jobs/reminderQueue.js';
import authRoutes from './routes/authRoutes.js';
import doctorRoutes from './routes/doctorRoutes.js';
import readingsRoutes from './routes/readingsRoutes.js';
import remindersRoutes from './routes/remindersRoutes.js';
import reportsRoutes from './routes/reportsRoutes.js';

export function createApp({
  db = pool,
  reportCache = createReportCache(),
  enqueueReminderJob = enqueueDailyReminderJob,
} = {}) {
  const app = express();
  app.locals.db = db;
  app.locals.reportCache = reportCache;
  app.locals.enqueueReminderJob = enqueueReminderJob;

  const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );
  app.use(express.json());

  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'sweety-api' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/readings', readingsRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/reminders', remindersRoutes);
  app.use('/api/doctor', doctorRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found.' });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500 && process.env.NODE_ENV !== 'test') {
      console.error(err);
    }
    res.status(status).json({
      error: status >= 500 ? 'Internal server error.' : err.message,
    });
  });

  return app;
}
