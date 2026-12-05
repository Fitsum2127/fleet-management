const crud = require('../../routes/crud');

module.exports = crud({
  table: 'drivers',
  fields: ['user_id', 'name', 'phone', 'license_category', 'license_expiry', 'rating', 'on_leave'],
  writeRoles: ['fleet_manager'],
});