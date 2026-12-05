import 'dotenv/config';
import mysql from 'mysql2/promise';

if (!process.argv.includes('--yes')) {
  console.log('This DELETES the whole database. Run again with: node src/scripts/resetDb.js --yes');
  process.exit(0);
}

const name = process.env.DB_NAME || 'hawassa_fleet';
try {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
  });
  await conn.query(`DROP DATABASE IF EXISTS \`${name}\``);
  await conn.end();
  console.log(`✅ Database "${name}" deleted. Now run: npm run db:init`);
} catch (err) {
  console.error('❌ Failed:', err.message);
  process.exitCode = 1;
}