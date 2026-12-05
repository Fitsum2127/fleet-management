import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { asyncHandler, httpError, generatePassword } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { notifyUser } from '../utils/notify.js';
import { publicPath, removeFile } from '../middleware/upload.js';

const BASE = `
  SELECT d.*, u.full_name, u.email, u.phone, u.is_active, u.department_id,
         v.plate_number AS vehicle_plate,
         DATEDIFF(d.license_expiry, CURDATE()) AS license_days_left,
         EXISTS(SELECT 1 FROM driver_leaves l
                WHERE l.driver_id = d.id AND l.status = 'approved'
                  AND CURDATE() BETWEEN l.start_date AND l.end_date) AS on_leave_today
  FROM drivers d
  JOIN users u ON u.id = d.user_id
  LEFT JOIN vehicles v ON v.id = d.assigned_vehicle_id`;

const decorate = (d) => ({ ...d, on_leave_today: !!d.on_leave_today, is_active: !!d.is_active });

export const listDrivers = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, license } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(u.full_name LIKE ? OR d.license_number LIKE ? OR d.employee_id LIKE ? OR u.email LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (status) { where.push('d.status = ?'); params.push(status); }
  if (license === 'expired') where.push('d.license_expiry < CURDATE()');
  if (license === 'expiring') {
    where.push('d.license_expiry >= CURDATE() AND d.license_expiry <= DATE_ADD(CURDATE(), INTERVAL 60 DAY)');
  }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM drivers d JOIN users u ON u.id = d.user_id ${w}`,
    params
  );
  const [rows] = await pool.query(`${BASE} ${w} ORDER BY d.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json(paged(rows.map(decorate), Number(total), { page, limit }));
});

async function loadDriverDetails(driverId) {
  const [rows] = await pool.query(`${BASE} WHERE d.id = ?`, [driverId]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const [[trips]] = await pool.query(
    `SELECT COUNT(*) AS trips, COALESCE(SUM(distance), 0) AS km
     FROM trips WHERE driver_id = ? AND status = 'completed'`,
    [driverId]
  );
  const [[rating]] = await pool.query(
    'SELECT ROUND(AVG(rating), 2) AS avg_rating, COUNT(*) AS reviews FROM feedback WHERE driver_id = ?',
    [driverId]
  );
  const [[fines]] = await pool.query(
    'SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount FROM traffic_fines WHERE driver_id = ?',
    [driverId]
  );
  const [[incidents]] = await pool.query('SELECT COUNT(*) AS count FROM incidents WHERE driver_id = ?', [driverId]);
  const [leaves] = await pool.query(
    'SELECT * FROM driver_leaves WHERE driver_id = ? ORDER BY start_date DESC LIMIT 5',
    [driverId]
  );

  return {
    driver: decorate(rows[0]),
    stats: {
      trips: Number(trips.trips),
      km: Number(trips.km),
      avg_rating: rating.avg_rating === null ? null : Number(rating.avg_rating),
      reviews: Number(rating.reviews),
      fines_count: Number(fines.count),
      fines_amount: Number(fines.amount),
      incidents: Number(incidents.count),
    },
    leaves,
  };
}

export const getDriver = asyncHandler(async (req, res) => {
  res.json(await loadDriverDetails(Number(req.params.id)));
});

export const getMyDriver = asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT id FROM drivers WHERE user_id = ?', [req.user.id]);
  if (!rows.length) throw httpError(404, 'errors.driverProfileMissing');
  res.json(await loadDriverDetails(rows[0].id));
});

export const createDriver = asyncHandler(async (req, res) => {
  const b = req.body;
  const photo = publicPath('drivers', req.file);
  const generated = !b.password;
  const plain = b.password || generatePassword();
  const hash = await bcrypt.hash(plain, 10);

  try {
    const driverId = await withTransaction(async (conn) => {
      const [[role]] = await conn.query("SELECT id FROM roles WHERE code = 'driver'");
      if (!role) throw httpError(500, 'errors.serverError');

      const [u] = await conn.query(
        `INSERT INTO users (full_name, email, phone, password_hash, role_id, department_id, must_change_password)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [b.full_name.trim(), b.email.toLowerCase().trim(), b.phone || null, hash, role.id, b.department_id || null]
      );
      const [d] = await conn.query(
        `INSERT INTO drivers
           (user_id, employee_id, license_number, license_grade, license_expiry, address, hire_date, assigned_vehicle_id, photo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          u.insertId, b.employee_id || null, b.license_number.trim(), b.license_grade || null,
          b.license_expiry, b.address || null, b.hire_date || null, b.assigned_vehicle_id || null, photo,
        ]
      );
      await notifyUser(u.insertId, { title: 'notif.welcome', message: 'notif.welcomeMsg', type: 'success' }, conn);
      return d.insertId;
    });

    res.locals.audit = {
      action: 'CREATE', entity: 'driver', entityId: driverId,
      newValues: { full_name: b.full_name, email: b.email, license_number: b.license_number, license_expiry: b.license_expiry },
    };
    res.status(201).json({ id: driverId, tempPassword: generated ? plain : null });
  } catch (err) {
    removeFile(photo);
    throw err;
  }
});

export const updateDriver = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query(`${BASE} WHERE d.id = ?`, [id]);
  if (!rows.length) {
    if (req.file) removeFile(publicPath('drivers', req.file));
    throw httpError(404, 'errors.notFound');
  }
  const old = rows[0];
  const b = req.body;
  const status = b.status || old.status;
  const photo = req.file ? publicPath('drivers', req.file) : old.photo;

  try {
    await withTransaction(async (conn) => {
      await conn.query(
        'UPDATE users SET full_name = ?, email = ?, phone = ?, department_id = ?, is_active = ? WHERE id = ?',
        [
          b.full_name.trim(), b.email.toLowerCase().trim(), b.phone || null,
          b.department_id || null, status === 'inactive' ? 0 : 1, old.user_id,
        ]
      );
      await conn.query(
        `UPDATE drivers
         SET employee_id = ?, license_number = ?, license_grade = ?, license_expiry = ?, address = ?,
             hire_date = ?, assigned_vehicle_id = ?, status = ?, photo = ?
         WHERE id = ?`,
        [
          b.employee_id || null, b.license_number.trim(), b.license_grade || null, b.license_expiry,
          b.address || null, b.hire_date || null, b.assigned_vehicle_id || null, status, photo, id,
        ]
      );
    });
  } catch (err) {
    if (req.file) removeFile(photo);
    throw err;
  }
  if (req.file) removeFile(old.photo);

  res.locals.audit = {
    action: 'UPDATE', entity: 'driver', entityId: id,
    oldValues: {
      full_name: old.full_name, email: old.email, license_number: old.license_number,
      license_expiry: old.license_expiry, status: old.status, assigned_vehicle_id: old.assigned_vehicle_id,
    },
    newValues: {
      full_name: b.full_name, email: b.email, license_number: b.license_number,
      license_expiry: b.license_expiry, status, assigned_vehicle_id: b.assigned_vehicle_id || null,
    },
  };
  res.json({ message: 'ok' });
});

export const deleteDriver = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT user_id, photo FROM drivers WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await withTransaction(async (conn) => {
    await conn.query('DELETE FROM drivers WHERE id = ?', [id]);
    await conn.query('DELETE FROM users WHERE id = ?', [rows[0].user_id]);
  });

  removeFile(rows[0].photo);
  res.locals.audit = { action: 'DELETE', entity: 'driver', entityId: id, oldValues: { user_id: rows[0].user_id } };
  res.json({ message: 'ok' });
});