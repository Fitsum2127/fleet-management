const crud = require('../../routes/crud');
const db = require('../../db');

module.exports = crud({
  table: 'fuel_logs',
  fields: ['vehicle_id', 'liters', 'cost', 'station', 'odometer', 'km_per_l', 'flag'],
  writeRoles: ['fleet_manager', 'driver'],
  listSql: `SELECT f.*, v.plate_number FROM fuel_logs f
            JOIN vehicles v ON v.id = f.vehicle_id ORDER BY f.id DESC`,
  beforeInsert: async (data) => {
    const [[v]] = await db.query('SELECT tank_capacity FROM vehicles WHERE id=?', [data.vehicle_id]);
    if (!v) throw Object.assign(new Error('Select a vehicle'), { status: 400 });
    const [[prev]] = await db.query('SELECT MAX(odometer) AS o FROM fuel_logs WHERE vehicle_id=?', [data.vehicle_id]);
    if (prev.o && Number(data.odometer) > prev.o && Number(data.liters) > 0) {
      data.km_per_l = ((Number(data.odometer) - prev.o) / Number(data.liters)).toFixed(2);
    }
    if (Number(data.liters) > v.tank_capacity) data.flag = 'Exceeds tank capacity';
    else if (data.km_per_l && Number(data.km_per_l) < 3) data.flag = 'Abnormal consumption';
    return data;
  },
  afterInsert: async (data) => {
    await db.query('UPDATE vehicles SET odometer = GREATEST(odometer, ?) WHERE id=?', [data.odometer, data.vehicle_id]);
  },
});