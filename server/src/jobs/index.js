import cron from 'node-cron';
import { runDailyChecks, runHousekeeping, runNightly } from './alertJobs.js';

const TZ = 'Africa/Addis_Ababa';

const guard = (name, fn) => async () => {
  try {
    await fn();
  } catch (err) {
    console.error(`Job ${name} failed:`, err.message);
  }
};

export function startJobs() {
  cron.schedule('0 6 * * *', guard('daily-checks', runDailyChecks), { timezone: TZ });
  cron.schedule('*/30 * * * *', guard('housekeeping', runHousekeeping), { timezone: TZ });
  cron.schedule('0 2 * * *', guard('nightly', runNightly), { timezone: TZ });

  setTimeout(guard('housekeeping-startup', runHousekeeping), 5000);
  setTimeout(guard('daily-checks-startup', runDailyChecks), 15000);
  console.log('⏰ Scheduled jobs started');
}