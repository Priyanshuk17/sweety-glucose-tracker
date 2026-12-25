import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { getTodayDateString } from '../utils/dates.js';
import { processDailyReminders } from './reminderService.js';

export const REMINDER_QUEUE_NAME = 'daily-reminders';
const DEFAULT_CRON = '0 20 * * *';

function createBullConnection() {
  const url = process.env.REDIS_URL;
  if (!url) return null;

  return new Redis(url, {
    maxRetriesPerRequest: null,
  });
}

let queueConnection = null;
let sharedQueue = null;

export function getReminderQueue() {
  if (!process.env.REDIS_URL) return null;

  if (!sharedQueue) {
    queueConnection = createBullConnection();
    sharedQueue = new Queue(REMINDER_QUEUE_NAME, {
      connection: queueConnection,
      defaultJobOptions: {
        removeOnComplete: 50,
        removeOnFail: 50,
      },
    });
  }

  return sharedQueue;
}

export async function enqueueDailyReminderJob(date = getTodayDateString()) {
  const queue = getReminderQueue();
  if (!queue) return null;

  const job = await queue.add('send-daily-reminders', { date });
  return {
    id: job.id,
    date,
  };
}

export async function scheduleDailyReminders() {
  const queue = getReminderQueue();
  if (!queue) return null;

  const pattern = process.env.REMINDER_CRON || DEFAULT_CRON;
  await queue.upsertJobScheduler(
    'daily-reminder-schedule',
    { pattern },
    {
      name: 'send-daily-reminders',
      data: {},
    }
  );
  return pattern;
}

export function startReminderWorker({ db }) {
  const connection = createBullConnection();
  if (!connection) {
    throw new Error('REDIS_URL must be set to start the BullMQ reminder worker.');
  }

  const worker = new Worker(
    REMINDER_QUEUE_NAME,
    async (job) => {
      const targetDate = job.data?.date || getTodayDateString();
      const summary = await processDailyReminders(db, targetDate);
      console.log(
        `[BullMQ] Job ${job.id} finished for ${targetDate}: ${summary.remindersCreated} new reminders (from ${summary.checkedUsers} users under 4 readings).`
      );
      return summary;
    },
    { connection }
  );

  worker.on('failed', (job, error) => {
    console.error(`[BullMQ] Job ${job?.id} failed:`, error.message);
  });

  return { worker, connection };
}

export async function closeReminderQueue() {
  if (sharedQueue) {
    await sharedQueue.close().catch(() => {});
    sharedQueue = null;
  }
  if (queueConnection) {
    await queueConnection.quit().catch(() => {});
    queueConnection = null;
  }
}
