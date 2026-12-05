const express = require('express');
const crypto = require('crypto');
const db = require('../../db');
const { auth, allow } = require('../../middleware/auth');
const audit = require('../../utils/audit');

const router = express.Router();
router.use(auth);

const BASE = `SELECT t.*, u.name AS requester, u.department, v.plate_number, d.name AS driver_name
  FROM trips t
  JOIN users u ON u.id = t.requester_id
  LEFT JOIN vehicles v ON v.id = t.vehicle_id
  LEFT JOIN drivers d ON d.id = t.driver_id`;

// List trips depending on who is asking
router.get('/', async (req, res) => {
  const { role, id, department } = req.user;
  let where = '';
  let params = [];
  if (role === 'staff') { where = 'WHERE t.requester_id=?'; params = [id]; }
  else if (role === 'dept_head') { where = 'WHERE u.department=? OR t.requester_id=?'; params = [department, id]; }
  else if (role === 'driver') { where = 'WHERE d.user_id=?'; params = [id]; }
  else if (role === 'security') { where = "WHERE t.status IN ('approved','in_progress')"; }
  const [rows] = await db.query(`${BASE} ${where} ORDER BY t.is_emergency DESC, t.id DESC`, params);
  res.json(rows);
});

// Submit a request. Emergency or dept-head requests skip the department head step.
router.post('/', allow('staff', 'dept_head'), async (req, res) => {
  const { destination, purpose, travel_date, travel_time, passengers, is_emergency } = req.body;
  if (!destination || !travel_date) return res.status(400).json({ message: 'Destination and date are required' });
  const emergency = is_emergency ? 1 : 0;
  const status = emergency || req.user.role === 'dept_head' ? 'pending_manager' : 'pending_head';
  const [r] = await db.query(
    `INSERT INTO trips (requester_id,destination,purpose,travel_date,travel_time,passengers,is_emergency,status)
     VALUES (?,?,?,?,?,?,?,?)`,
    [req.user.id, destination, purpose || '', travel_date, travel_time || null, passengers || 1, emergency, status]
  );
  await audit(req.user.id, emergency ? 'EMERGENCY trip request' : 'Trip request', `Trip #${r.insertId}`);
  res.status(201).json({ id: r.insertId });
});

// Step 1: department head approves
router.put('/:id/head-approve', allow('dept_head'), async (req, res) => {
  await db.query("UPDATE trips SET status='pending_manager' WHERE id=? AND status='pending_head'", [req.params.id]);
  await audit(req.user.id, 'Head approved trip', `Trip #${req.params.id}`);
  res.json({ message: 'ok' });
});

// Step 2: fleet manager assigns vehicle + driver and approves -> gate pass token created
router.put('/:id/approve', allow('fleet_manager'), async (req, res) => {
  const { vehicle_id, driver_id } = req.body;
  if (!vehicle_id || !driver_id) return res.status(400).json({ message: 'Select a vehicle and a driver' });
  const [[v]] = await db.query('SELECT status FROM vehicles WHERE id=?', [vehicle_id]);
  const [[d]] = await db.query('SELECT on_leave FROM drivers WHERE id=?', [driver_id]);
  if (!v || v.status !== 'available') return res.status(400).json({ message: 'Vehicle is not available' });
  if (!d || d.on_leave) return res.status(400).json({ message: 'Driver is on leave or not found' });
  const token = crypto.randomBytes(16).toString('hex');
  await db.query(
    "UPDATE trips SET status='approved', vehicle_id=?, driver_id=?, gate_token=? WHERE id=? AND status='pending_manager'",
    [vehicle_id, driver_id, token, req.params.id]
  );
  await audit(req.user.id, 'Manager approved trip', `Trip #${req.params.id}`);
  res.json({ message: 'Approved' });
});

router.put('/:id/reject', allow('dept_head', 'fleet_manager'), async (req, res) => {
  await db.query("UPDATE trips SET status='rejected' WHERE id=? AND status IN ('pending_head','pending_manager')", [req.params.id]);
  await audit(req.user.id, 'Rejected trip', `Trip #${req.params.id}`);
  res.json({ message: 'Rejected' });
});

// Driver starts trip
router.put('/:id/start', allow('driver'), async (req, res) => {
  const { start_odometer } = req.body;
  if (!start_odometer) return res.status(400).json({ message: 'Enter the start odometer' });
  const [[t]] = await db.query(
    `SELECT t.* FROM trips t JOIN drivers d ON d.id=t.driver_id
     WHERE t.id=? AND d.user_id=? AND t.status='approved'`, [req.params.id, req.user.id]);
  if (!t) return res.status(400).json({ message: 'Trip not found or not assigned to you' });
  await db.query("UPDATE trips SET status='in_progress', start_odometer=? WHERE id=?", [start_odometer, t.id]);
  await db.query("UPDATE vehicles SET status='in_use' WHERE id=?", [t.vehicle_id]);
  await audit(req.user.id, 'Trip started', `Trip #${t.id}`);
  res.json({ message: 'Started' });
});

// Driver ends trip
router.put('/:id/end', allow('driver'), async (req, res) => {
  const { end_odometer } = req.body;
  const [[t]] = await db.query(
    `SELECT t.* FROM trips t JOIN drivers d ON d.id=t.driver_id
     WHERE t.id=? AND d.user_id=? AND t.status='in_progress'`, [req.params.id, req.user.id]);
  if (!t) return res.status(400).json({ message: 'Trip not found or not started' });
  if (!end_odometer || Number(end_odometer) < t.start_odometer) {
    return res.status(400).json({ message: 'End odometer must be at least the start odometer' });
  }
  await db.query("UPDATE trips SET status='completed', end_odometer=? WHERE id=?", [end_odometer, t.id]);
  await db.query("UPDATE vehicles SET status='available', odometer=GREATEST(odometer,?) WHERE id=?", [end_odometer, t.vehicle_id]);
  await audit(req.user.id, 'Trip completed', `Trip #${t.id}`);
  res.json({ message: 'Completed' });
});

// Security verifies a gate pass code
router.post('/verify', allow('security'), async (req, res) => {
  const token = (req.body.token || '').trim();
  const [[t]] = await db.query(`${BASE} WHERE t.gate_token=? AND t.status IN ('approved','in_progress')`, [token]);
  if (!t) return res.status(404).json({ valid: false, message: 'Invalid or expired gate pass' });
  await audit(req.user.id, 'Gate pass verified', `Trip #${t.id}`);
  res.json({ valid: true, trip: t });
});

module.exports = router;