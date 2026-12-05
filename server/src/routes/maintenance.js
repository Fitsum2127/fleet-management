const crud = require('../../routes/crud');
const db = require('../../db');
const { allow } = require('../../middleware/auth');
const audit = require('../../utils/audit');

const router = crud({
  table: 'maintenance',
  fields: ['vehicle_id', 'type', 'description', 'cost'],
  writeRoles: ['fleet_manager', 'mechanic', 'driver'],
  listSql: `SELECT m.*, v.plate_number FROM maintenance m
            JOIN vehicles v ON v.id = m.vehicle_id ORDER BY m.id DESC`,
  afterInsert: async (data) => {
    await db.query("UPDATE vehicles SET status='maintenance' WHERE id=?", [data.vehicle_id]);
  },
});

// Mark a repair/service as finished
router.put('/:id/done', allow('fleet_manager', 'mechanic'), async (req, res) => {
  const [[m]] = await db.query('SELECT * FROM maintenance WHERE id=?', [req.params.id]);
  if (!m) return res.status(404).json({ message: 'Not found' });
  await db.query("UPDATE maintenance SET status='done' WHERE id=?", [m.id]);
  await db.query("UPDATE vehicles SET status='available' WHERE id=?", [m.vehicle_id]);
  if (m.type === 'preventive') {
    await db.query('UPDATE vehicles SET last_service_odo = odometer WHERE id=?', [m.vehicle_id]);
  }
  await audit(req.user.id, 'Maintenance completed', `Record #${m.id}`);
  res.json({ message: 'Done' });
});

module.exports = router;