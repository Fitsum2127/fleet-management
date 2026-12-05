const express = require('express');
const db = require('../../db');
const { auth } = require('../../middleware/auth');

const router = express.Router();

router.get('/stats', auth, async (req, res) => {
  const [st] = await db.query('SELECT status, COUNT(*) AS c FROM vehicles GROUP BY status');
  const byStatus = { available: 0, in_use: 0, maintenance: 0, out_of_service: 0 };
  st.forEach((r) => (byStatus[r.status] = Number(r.c)));
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);

  const [[p]] = await db.query("SELECT COUNT(*) AS c FROM trips WHERE status IN ('pending_head','pending_manager')");

  const [fuel] = await db.query(
    "SELECT DATE_FORMAT(created_at,'%Y-%m') AS m, SUM(cost) AS total FROM fuel_logs GROUP BY m ORDER BY m DESC LIMIT 6");
  const [rep] = await db.query(
    "SELECT DATE_FORMAT(created_at,'%Y-%m') AS m, SUM(cost) AS total FROM maintenance GROUP BY m ORDER BY m DESC LIMIT 6");
  const map = {};
  fuel.forEach((r) => (map[r.m] = { m: r.m, fuel: Number(r.total), repair: 0 }));
  rep.forEach((r) => {
    map[r.m] = map[r.m] || { m: r.m, fuel: 0, repair: 0 };
    map[r.m].repair = Number(r.total);
  });
  const monthly = Object.values(map).sort((a, b) => a.m.localeCompare(b.m));

  const [alerts] = await db.query(`
    SELECT plate_number AS name, 'Insurance expiring' AS type, insurance_expiry AS due FROM vehicles
      WHERE insurance_expiry IS NOT NULL AND insurance_expiry <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
    UNION ALL
    SELECT plate_number, 'Inspection (Bolo) expiring', inspection_expiry FROM vehicles
      WHERE inspection_expiry IS NOT NULL AND inspection_expiry <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
    UNION ALL
    SELECT name, 'Driver license expiring', license_expiry FROM drivers
      WHERE license_expiry IS NOT NULL AND license_expiry <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
    UNION ALL
    SELECT plate_number, 'Service due (every 5,000 km)', NULL FROM vehicles
      WHERE odometer - last_service_odo >= 5000
  `);

  res.json({ total, byStatus, pendingTrips: Number(p.c), monthly, alerts });
});

module.exports = router;