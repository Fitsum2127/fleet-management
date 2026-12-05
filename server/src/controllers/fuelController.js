import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { todayStr } from '../utils/dates.js';
import { driverOf } from '../utils/driverLookup.js';
import { notifyRole } from '../utils/notify.js';
import { publicPath, removeFile } from '../middleware/upload.js';
import { checkBudget } from '../services/budgetService.js';

const RAPID_REFILL_HOURS = 6;
const LOW_DISTANCE_KM = 20;
const LOW_DISTANCE_MIN_LITERS = 10;
const LOW_EFFICIENCY_RATIO = 0.6;
const round2 = (n) => Math.round(n * 100) / 100;

const BASE = `
  SELECT f.*, v.plate_number, v.make, v.model, v.tank_capacity, u.full_name AS driver_name, fv.code AS voucher_code,
         (SELECT COUNT(*) FROM fuel_flags ff WHERE ff.fuel_log_id = f.id AND ff.status = 'open') AS open_flags
  FROM fuel_logs f
  JOIN vehicles v ON v.id = f.vehicle_id
  LEFT JOIN drivers d ON d.id = f.driver_id
  LEFT JOIN users u ON u.id = d.user_id
  LEFT JOIN fuel_vouchers fv ON fv.id = f.voucher_id`;

const COUNT = `
  SELECT COUNT(*) AS total
  FROM fuel_logs f
  JOIN vehicles v ON v.id = f.vehicle_id
  LEFT JOIN drivers d ON d.id = f.driver_id
  LEFT JOIN users u ON u.id = d.user_id`;

const decorate = (r) => ({ ...r, flagged: !!r.flagged, open_flags: Number(r.open_flags) });

export const listFuelLogs = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, vehicle_id, driver_id, flagged, from, to } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    where.push('f.driver_id = ?');
    params.push(driver.id);
  } else if (driver_id) {
    where.push('f.driver_id = ?');
    params.push(driver_id);
  }
  if (q) {
    where.push('(v.plate_number LIKE ? OR f.station LIKE ? OR u.full_name LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (vehicle_id) { where.push('f.vehicle_id = ?'); params.push(vehicle_id); }
  if (flagged === '1') where.push('f.flagged = 1');
  if (from) { where.push('f.fuel_date >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('f.fuel_date <= ?'); params.push(`${to} 23:59:59`); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`${COUNT} ${w}`, params);
  const [rows] = await pool.query(`${BASE} ${w} ORDER BY f.fuel_date DESC, f.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json(paged(rows.map(decorate), Number(total), { page, limit }));
});

export const getFuelLog = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query(`${BASE} WHERE f.id = ?`, [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  if (req.user.role === 'driver') {
    const driver = await driverOf(req.user.id);
    if (rows[0].driver_id !== driver.id) throw httpError(404, 'errors.notFound');
  }
  const [flags] = await pool.query('SELECT * FROM fuel_flags WHERE fuel_log_id = ? ORDER BY id', [id]);
  res.json({ fuel_log: decorate(rows[0]), flags });
});

export const createFuelLog = asyncHandler(async (req, res) => {
  const b = req.body;
  const receipt = publicPath('fuel', req.file);

  try {
    const liters = Number(b.liters);
    const price = Number(b.price_per_liter);
    const odometer = Number(b.odometer);
    const fuelDate = b.fuel_date ? new Date(b.fuel_date) : new Date();
    if (Number.isNaN(fuelDate.getTime())) throw httpError(422, 'errors.validation');
    if (fuelDate.getTime() > Date.now() + 5 * 60 * 1000) throw httpError(400, 'errors.futureDate');

    let driverId = null;
    if (req.user.role === 'driver') driverId = (await driverOf(req.user.id)).id;
    else if (b.driver_id) driverId = Number(b.driver_id);

    const result = await withTransaction(async (conn) => {
      const [[vehicle]] = await conn.query('SELECT * FROM vehicles WHERE id = ? FOR UPDATE', [b.vehicle_id]);
      if (!vehicle) throw httpError(404, 'errors.notFound');

      const [prevRows] = await conn.query(
        'SELECT liters, odometer, fuel_date FROM fuel_logs WHERE vehicle_id = ? AND fuel_date <= ? ORDER BY fuel_date DESC, id DESC LIMIT 1',
        [vehicle.id, fuelDate]
      );
      const prev = prevRows[0] || null;
      if (prev && odometer < Number(prev.odometer)) throw httpError(400, 'errors.odometerLower');

      const kmSince = prev ? odometer - Number(prev.odometer) : null;
      const kmpl = kmSince !== null && kmSince > 0 && liters > 0 ? round2(kmSince / liters) : null;

      let voucher = null;
      if (b.voucher_code) {
        const [vr] = await conn.query('SELECT * FROM fuel_vouchers WHERE code = ? FOR UPDATE', [String(b.voucher_code).trim().toUpperCase()]);
        voucher = vr[0];
        if (!voucher) throw httpError(404, 'errors.voucherNotFound');
        if (voucher.status !== 'approved') throw httpError(400, 'errors.voucherNotApproved');
        if (voucher.expiry_date < todayStr()) throw httpError(400, 'errors.voucherExpired');
        if (voucher.vehicle_id !== vehicle.id) throw httpError(400, 'errors.voucherVehicle');
        if (liters > Number(voucher.liters) + 0.01) throw httpError(400, 'errors.exceedsVoucher');
      }

      const [hist] = await conn.query(
        'SELECT km_per_liter FROM fuel_logs WHERE vehicle_id = ? AND km_per_liter IS NOT NULL ORDER BY fuel_date DESC, id DESC LIMIT 10',
        [vehicle.id]
      );
      const avg = hist.length >= 3 ? hist.reduce((s, r) => s + Number(r.km_per_liter), 0) / hist.length : null;

      const flags = [];
      if (liters > Number(vehicle.tank_capacity)) {
        flags.push({ code: 'liters_exceed_tank', reason: `Liters (${liters}) exceed tank capacity (${vehicle.tank_capacity})` });
      }
      if (prev && liters >= LOW_DISTANCE_MIN_LITERS && kmSince < LOW_DISTANCE_KM) {
        flags.push({ code: 'low_distance', reason: `Only ${kmSince} km since last fill for ${liters} liters` });
      }
      if (kmpl !== null && avg !== null && kmpl < avg * LOW_EFFICIENCY_RATIO) {
        flags.push({ code: 'low_efficiency', reason: `Efficiency ${kmpl} km/l is far below the vehicle average ${round2(avg)} km/l` });
      }
      if (prev) {
        const hours = (fuelDate.getTime() - new Date(prev.fuel_date).getTime()) / 3600000;
        if (hours >= 0 && hours < RAPID_REFILL_HOURS) {
          flags.push({ code: 'rapid_refill', reason: `Refilled ${round2(hours)} hours after the previous fill` });
        }
      }

      const total = round2(liters * price);
      const [ins] = await conn.query(
        `INSERT INTO fuel_logs
           (vehicle_id, driver_id, liters, price_per_liter, total_cost, station, odometer, fuel_date, receipt_photo,
            km_since_last, km_per_liter, voucher_id, flagged, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          vehicle.id, driverId, liters, price, total, b.station || null, odometer, fuelDate, receipt,
          kmSince !== null && kmSince >= 0 ? kmSince : null, kmpl, voucher?.id ?? null, flags.length ? 1 : 0, req.user.id,
        ]
      );

      for (const f of flags) {
        await conn.query('INSERT INTO fuel_flags (fuel_log_id, reason_code, reason) VALUES (?, ?, ?)', [ins.insertId, f.code, f.reason]);
      }
      if (voucher) await conn.query("UPDATE fuel_vouchers SET status = 'redeemed', redeemed_at = NOW() WHERE id = ?", [voucher.id]);
      await conn.query('UPDATE vehicles SET current_odometer = GREATEST(current_odometer, ?) WHERE id = ?', [odometer, vehicle.id]);

      let departmentId = vehicle.department_id;
      if (!departmentId && driverId) {
        const [[du]] = await conn.query('SELECT u.department_id FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.id = ?', [driverId]);
        departmentId = du?.department_id ?? null;
      }
      await conn.query(
        `INSERT INTO expenses (department_id, vehicle_id, category, amount, reference_type, reference_id, description, expense_date, created_by)
         VALUES (?, ?, 'fuel', ?, 'fuel_log', ?, ?, ?, ?)`,
        [departmentId, vehicle.id, total, ins.insertId, `Fuel ${liters} L at ${b.station || 'station'}`, todayStr(), req.user.id]
      );
      await checkBudget(conn, departmentId);

      if (flags.length) {
        await notifyRole('fleet_manager', {
          title: 'notif.fuelRedFlag', message: 'notif.fuelRedFlagMsg', type: 'warning', link: '/fuel/flags',
          params: { plate: vehicle.plate_number, count: flags.length },
        }, conn);
      }
      return { id: ins.insertId, flags, km_per_liter: kmpl, total_cost: total };
    });

    res.locals.audit = {
      action: 'CREATE', entity: 'fuel_log', entityId: result.id,
      newValues: { vehicle_id: Number(b.vehicle_id), liters, odometer, total_cost: result.total_cost, flags: result.flags.map((f) => f.code) },
    };
    res.status(201).json({ id: result.id, flagged: result.flags.length > 0, flags: result.flags, km_per_liter: result.km_per_liter });
  } catch (err) {
    removeFile(receipt);
    throw err;
  }
});

export const updateFuelLog = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM fuel_logs WHERE id = ?', [id]);
  if (!rows.length) {
    if (req.file) removeFile(publicPath('fuel', req.file));
    throw httpError(404, 'errors.notFound');
  }
  const old = rows[0];
  const price = b2num(req.body.price_per_liter, Number(old.price_per_liter));
  const total = round2(Number(old.liters) * price);
  const receipt = req.file ? publicPath('fuel', req.file) : old.receipt_photo;

  await withTransaction(async (conn) => {
    await conn.query('UPDATE fuel_logs SET price_per_liter = ?, total_cost = ?, station = ?, receipt_photo = ? WHERE id = ?', [
      price, total, req.body.station ?? old.station, receipt, id,
    ]);
    await conn.query("UPDATE expenses SET amount = ? WHERE reference_type = 'fuel_log' AND reference_id = ?", [total, id]);
  });
  if (req.file) removeFile(old.receipt_photo);

  res.locals.audit = {
    action: 'UPDATE', entity: 'fuel_log', entityId: id,
    oldValues: { price_per_liter: old.price_per_liter, total_cost: old.total_cost, station: old.station },
    newValues: { price_per_liter: price, total_cost: total, station: req.body.station ?? old.station },
  };
  res.json({ message: 'ok' });
});

function b2num(v, fallback) {
  const n = Number(v);
  return v === undefined || v === '' || Number.isNaN(n) ? fallback : n;
}

export const deleteFuelLog = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM fuel_logs WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const old = rows[0];

  await withTransaction(async (conn) => {
    await conn.query("DELETE FROM expenses WHERE reference_type = 'fuel_log' AND reference_id = ?", [id]);
    await conn.query('DELETE FROM fuel_logs WHERE id = ?', [id]);
    if (old.voucher_id) {
      await conn.query("UPDATE fuel_vouchers SET status = 'approved', redeemed_at = NULL WHERE id = ? AND status = 'redeemed'", [old.voucher_id]);
    }
  });
  removeFile(old.receipt_photo);

  res.locals.audit = {
    action: 'DELETE', entity: 'fuel_log', entityId: id,
    oldValues: { vehicle_id: old.vehicle_id, liters: old.liters, odometer: old.odometer, total_cost: old.total_cost },
  };
  res.json({ message: 'ok' });
});

export const listFlags = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { status, reason_code, vehicle_id } = req.query;
  const where = [];
  const params = [];

  if (status) { where.push('ff.status = ?'); params.push(status); }
  if (reason_code) { where.push('ff.reason_code = ?'); params.push(reason_code); }
  if (vehicle_id) { where.push('f.vehicle_id = ?'); params.push(vehicle_id); }

  const w = whereClause(where);
  const join = `FROM fuel_flags ff
    JOIN fuel_logs f ON f.id = ff.fuel_log_id
    JOIN vehicles v ON v.id = f.vehicle_id
    LEFT JOIN drivers d ON d.id = f.driver_id
    LEFT JOIN users u ON u.id = d.user_id
    LEFT JOIN users ru ON ru.id = ff.reviewed_by`;

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${join} ${w}`, params);
  const [rows] = await pool.query(
    `SELECT ff.*, f.vehicle_id, f.liters, f.odometer, f.fuel_date, f.km_per_liter, f.km_since_last,
            v.plate_number, u.full_name AS driver_name, ru.full_name AS reviewer_name
     ${join} ${w} ORDER BY ff.status = 'open' DESC, ff.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});

export const reviewFlag = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [r] = await pool.query(
    "UPDATE fuel_flags SET status = 'reviewed', reviewed_by = ?, reviewed_at = NOW() WHERE id = ? AND status = 'open'",
    [req.user.id, id]
  );
  if (!r.affectedRows) throw httpError(409, 'errors.invalidState');

  res.locals.audit = { action: 'UPDATE', entity: 'fuel_flag', entityId: id, oldValues: { status: 'open' }, newValues: { status: 'reviewed' } };
  res.json({ message: 'ok' });
});

export const efficiency = asyncHandler(async (req, res) => {
  const { vehicle_id, from, to } = req.query;

  if (vehicle_id) {
    const where = ['vehicle_id = ?', 'km_per_liter IS NOT NULL'];
    const params = [vehicle_id];
    if (from) { where.push('fuel_date >= ?'); params.push(`${from} 00:00:00`); }
    if (to) { where.push('fuel_date <= ?'); params.push(`${to} 23:59:59`); }

    const [series] = await pool.query(
      `SELECT id, fuel_date, liters, km_since_last, km_per_liter, odometer
       FROM fuel_logs WHERE ${where.join(' AND ')} ORDER BY fuel_date ASC, id ASC LIMIT 200`,
      params
    );
    const average = series.length ? round2(series.reduce((s, r) => s + Number(r.km_per_liter), 0) / series.length) : null;
    return res.json({ average, series });
  }

  const conditions = [];
  const params = [];
  if (from) { conditions.push('f.fuel_date >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { conditions.push('f.fuel_date <= ?'); params.push(`${to} 23:59:59`); }

  const [rows] = await pool.query(
    `SELECT v.id, v.plate_number, v.make, v.model, COUNT(f.id) AS fills,
            COALESCE(SUM(f.liters), 0) AS liters, COALESCE(SUM(f.total_cost), 0) AS cost,
            COALESCE(SUM(f.km_since_last), 0) AS km, ROUND(AVG(f.km_per_liter), 2) AS avg_kmpl
     FROM vehicles v
     LEFT JOIN fuel_logs f ON f.vehicle_id = v.id ${conditions.length ? `AND ${conditions.join(' AND ')}` : ''}
     GROUP BY v.id, v.plate_number, v.make, v.model
     ORDER BY avg_kmpl IS NULL, avg_kmpl DESC`,
    params
  );
  res.json({
    vehicles: rows.map((r) => ({
      ...r, fills: Number(r.fills), liters: Number(r.liters), cost: Number(r.cost), km: Number(r.km),
      avg_kmpl: r.avg_kmpl === null ? null : Number(r.avg_kmpl),
    })),
  });
});

export const fuelStats = asyncHandler(async (req, res) => {
  const [monthly] = await pool.query(
    `SELECT DATE_FORMAT(fuel_date, '%Y-%m') AS month, SUM(liters) AS liters, SUM(total_cost) AS cost, COUNT(*) AS fills
     FROM fuel_logs
     WHERE fuel_date >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 11 MONTH)
     GROUP BY month ORDER BY month`
  );
  const [[open]] = await pool.query("SELECT COUNT(*) AS n FROM fuel_flags WHERE status = 'open'");
  const [[thisMonth]] = await pool.query(
    `SELECT COALESCE(SUM(liters), 0) AS liters, COALESCE(SUM(total_cost), 0) AS cost
     FROM fuel_logs WHERE DATE_FORMAT(fuel_date, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`
  );
  res.json({
    monthly: monthly.map((m) => ({ month: m.month, liters: Number(m.liters), cost: Number(m.cost), fills: Number(m.fills) })),
    openFlags: Number(open.n),
    thisMonth: { liters: Number(thisMonth.liters), cost: Number(thisMonth.cost) },
  });
});