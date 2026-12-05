const crud = require('../../routes/crud');
const db = require('../../db');

module.exports = crud({
  table: 'vehicles',
  fields: ['plate_number', 'model', 'chassis_number', 'seats', 'tank_capacity', 'fuel_type',
    'purchase_date', 'odometer', 'insurance_expiry', 'inspection_expiry', 'status'],
  writeRoles: ['fleet_manager'],
  afterInsert: async (data, id) => {
    await db.query('UPDATE vehicles SET last_service_odo = odometer WHERE id=?', [id]);
  },
});