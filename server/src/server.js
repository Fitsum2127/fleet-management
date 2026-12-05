import 'dotenv/config';
import app from './app.js';
import pool from './config/db.js';
import { startJobs } from './jobs/index.js';
import { startSimulator } from './services/gpsService.js';

const PORT = process.env.PORT || 5000;

try {
  await pool.query('SELECT 1');
  console.log('✅ MySQL connected');
} catch (err) {
  console.error('❌ MySQL connection failed:', err.message);
  console.error('   Check that MySQL is running and that server/.env is correct, then run: npm run db:init');
  process.exit(1);
}

app.listen(PORT, () => console.log(`🚀 API running on http://localhost:${PORT}`));

if (process.env.JOBS !== 'off') startJobs();
if (process.env.GPS_SIMULATOR !== 'off') {
  startSimulator().catch((err) => console.error('GPS simulator failed to start:', err.message));
}