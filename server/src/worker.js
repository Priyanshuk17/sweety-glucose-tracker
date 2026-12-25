import 'dotenv/config';
import { pool } from './db/pool.js';
import {
  closeReminderQueue,
  scheduleDailyReminders,
  startReminderWorker,
} from './jobs/reminderQueue.js';

async function main() {
  const pattern = await scheduleDailyReminders();
  const { worker, connection } = startReminderWorker({ db: pool });

  console.log(`Sweety BullMQ reminder worker started (schedule: "${pattern}").`);

  async function shutdown() {
    console.log('Shutting down reminder worker...');
    await worker.close().catch(() => {});
    await connection.quit().catch(() => {});
    await closeReminderQueue();
    await pool.end().catch(() => {});
    process.exit(0);
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('Worker failed to start:', error);
  process.exit(1);
});
