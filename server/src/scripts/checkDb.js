import 'dotenv/config';
import pool from '../config/db.js';

try {
  const [tables] = await pool.query(
    'SELECT TABLE_NAME AS name, TABLE_ROWS AS approx_rows FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME'
  );
  console.log(`Database has ${tables.length} table(s):`);
  for (const t of tables) {
    const [[c]] = await pool.query(`SELECT COUNT(*) AS n FROM \`${t.name}\``);
    console.log(`  - ${t.name}: ${c.n} row(s)`);
  }
  const [cols] = await pool.query(
    "SELECT COLUMN_TYPE AS type FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'id'"
  );
  if (cols.length) console.log(`\nusers.id column type: ${cols[0].type}  (should be: int unsigned)`);
} catch (err) {
  console.error('❌ Failed:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}