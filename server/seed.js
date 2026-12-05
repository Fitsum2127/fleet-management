require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./db');

(async () => {
  const pw = await bcrypt.hash('Pass@123', 10);
  const users = [
    ['System Admin', 'admin@hu.edu.et', 'admin', 'IT'],
    ['Fleet Manager', 'manager@hu.edu.et', 'fleet_manager', 'Transport'],
    ['Department Head', 'head@hu.edu.et', 'dept_head', 'Computer Science'],
    ['Staff Member', 'staff@hu.edu.et', 'staff', 'Computer Science'],
    ['Driver Abebe', 'driver@hu.edu.et', 'driver', 'Transport'],
    ['Mechanic Kebede', 'mechanic@hu.edu.et', 'mechanic', 'Garage'],
    ['Gatekeeper', 'gate@hu.edu.et', 'security', 'Security'],
    ['Finance Officer', 'finance@hu.edu.et', 'finance', 'Finance'],
  ];
  for (const u of users) {
    await db.query('INSERT IGNORE INTO users (name,email,password,role,department) VALUES (?,?,?,?,?)',
      [u[0], u[1], pw, u[2], u[3]]);
  }

  const vehicles = [
    ['HU-001', 'Toyota Land Cruiser', 'CH100001', 7, 90, 'diesel', 42000],
    ['HU-002', 'Toyota Hiace', 'CH100002', 14, 70, 'diesel', 88000],
    ['HU-003', 'Isuzu Bus', 'CH100003', 45, 150, 'diesel', 120500],
    ['HU-004', 'Toyota Corolla', 'CH100004', 4, 50, 'petrol', 30000],
  ];
  for (const v of vehicles) {
    await db.query(
      `INSERT IGNORE INTO vehicles
       (plate_number,model,chassis_number,seats,tank_capacity,fuel_type,odometer,last_service_odo,insurance_expiry,inspection_expiry)
       VALUES (?,?,?,?,?,?,?,?,DATE_ADD(CURDATE(), INTERVAL 20 DAY),DATE_ADD(CURDATE(), INTERVAL 200 DAY))`,
      [v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[6] - 1000]);
  }

  const [[du]] = await db.query("SELECT id FROM users WHERE email='driver@hu.edu.et'");
  await db.query(
    `INSERT INTO drivers (user_id,name,phone,license_category,license_expiry)
     SELECT ?,?,?,?,DATE_ADD(CURDATE(), INTERVAL 365 DAY) FROM DUAL
     WHERE NOT EXISTS (SELECT 1 FROM drivers WHERE user_id=?)`,
    [du.id, 'Driver Abebe', '0911000000', 'Category 3', du.id]);

  console.log('Seed finished. Login password for all demo users: Pass@123');
  process.exit();
})();