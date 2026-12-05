import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';

const DEMO_PASSWORD = 'Password@123';

const roles = [
  ['system_admin', 'System Admin', 'የሲስተም አስተዳዳሪ'],
  ['fleet_manager', 'Fleet Manager (Transport Head)', 'የተሽከርካሪ አስተዳደር ሃላፊ'],
  ['department_head', 'Department Head / Staff', 'የመምሪያ ኃላፊ / ሰራተኛ'],
  ['driver', 'Driver', 'አሽከርካሪ'],
  ['mechanic', 'Mechanic / Garage Staff', 'መካኒክ'],
  ['gatekeeper', 'Security / Gatekeeper', 'የጥበቃ ሠራተኛ'],
  ['finance', 'Finance and Procurement Officer', 'የፋይናንስ እና ግዢ ኦፊሰር'],
  ['storekeeper', 'Storekeeper', 'ንብረት ከፋይ'],
];

const departments = [
  ['TRD', 'Transport Directorate', 'የትራንስፖርት ዳይሬክቶሬት'],
  ['IOT', 'Institute of Technology', 'ቴክኖሎጂ ኢንስቲትዩት'],
  ['AGR', 'College of Agriculture', 'ግብርና ኮሌጅ'],
  ['CMHS', 'College of Medicine and Health Sciences', 'ህክምና እና ጤና ሳይንስ ኮሌጅ'],
  ['CBE', 'College of Business and Economics', 'ቢዝነስ እና ኢኮኖሚክስ ኮሌጅ'],
  ['CNCS', 'College of Natural and Computational Sciences', 'የተፈጥሮ እና ኮምፒውቴሽናል ሳይንስ ኮሌጅ'],
];

// [email, full name, phone, role code, department code]
const users = [
  ['admin@hawassa.edu.et', 'Abebe Kebede', '+251911000001', 'system_admin', 'TRD'],
  ['fleet@hawassa.edu.et', 'Tigist Alemu', '+251911000002', 'fleet_manager', 'TRD'],
  ['depthead@hawassa.edu.et', 'Dr. Dawit Tesfaye', '+251911000003', 'department_head', 'IOT'],
  ['driver@hawassa.edu.et', 'Mulugeta Bekele', '+251911000004', 'driver', 'TRD'],
  ['mechanic@hawassa.edu.et', 'Yohannes Desta', '+251911000005', 'mechanic', 'TRD'],
  ['gate@hawassa.edu.et', 'Getachew Lemma', '+251911000006', 'gatekeeper', 'TRD'],
  ['finance@hawassa.edu.et', 'Selam Tadesse', '+251911000007', 'finance', 'TRD'],
  ['store@hawassa.edu.et', 'Bethlehem Worku', '+251911000008', 'storekeeper', 'TRD'],
];

try {
  for (const r of roles) {
    await pool.query(
      `INSERT INTO roles (code, name, name_am) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), name_am = VALUES(name_am)`,
      r
    );
  }
  for (const d of departments) {
    await pool.query(
      `INSERT INTO departments (code, name, name_am) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), name_am = VALUES(name_am)`,
      d
    );
  }

  const [roleRows] = await pool.query('SELECT id, code FROM roles');
  const [deptRows] = await pool.query('SELECT id, code FROM departments');
  const roleId = Object.fromEntries(roleRows.map((r) => [r.code, r.id]));
  const deptId = Object.fromEntries(deptRows.map((d) => [d.code, d.id]));
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);

  let created = 0;
  for (const [email, name, phone, role, dept] of users) {
    const [exists] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (exists.length) continue;
    const [result] = await pool.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role_id, department_id, must_change_password)
       VALUES (?, ?, ?, ?, ?, ?, 0)`,
      [name, email, phone, hash, roleId[role], deptId[dept]]
    );
    await pool.query(
      `INSERT INTO notifications (user_id, title, message, type) VALUES (?, 'notif.welcome', 'notif.welcomeMsg', 'success')`,
      [result.insertId]
    );
    created++;
  }

  console.log(`✅ Seed complete: ${roles.length} roles, ${departments.length} departments, ${created} new demo users`);
  console.log(`   Demo password for every account: ${DEMO_PASSWORD}`);
} catch (err) {
  console.error('❌ Seed failed:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}