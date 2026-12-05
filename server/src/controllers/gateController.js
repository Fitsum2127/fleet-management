import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { startTrip, completeTrip } from '../services/tripService.js';

const PASS_SELECT = `
  SELECT gp.*, t.status AS trip_status, t.request_id,
         tr.request_no, tr.destination, tr.purpose, tr.passenger_count, tr.trip_date, tr.return_date, tr.requester_id,
         v.plate_number, v.make, v.model, v.status AS vehicle_status, v.current_odometer,
         u.full_name AS driver_name, d.license_number
  FROM gate_passes gp
  JOIN trips t ON t.id = gp.trip_id
  JOIN trip_requests tr ON tr.id = t.request_id
  JOIN vehicles v ON v.id = gp.vehicle_id
  JOIN drivers d ON d.id = gp.driver_id
  JOIN users u ON u.id = d.user_id`;

const summarize = (p) => ({
  id: p.id, code: p.code, status: p.status, plate_number: p.plate_number, make: p.make, model: p.model,
  driver_name: p.driver_name, request_no: p.request_no, destination: p.destination,
  passenger_count: p.passenger_count, exit_time: p.exit_time, entry_time: p.entry_time,
  exit_odometer: p.exit_odometer, entry_odometer: p.entry_odometer,
});

export const scanPass = asyncHandler(async (req, res) => {
  const token = String(req.body.token).trim();
  const odometer = Number(req.body.odometer);

  const reject = async (reason, pass = null) => {
    await pool.query(
      `INSERT INTO gate_logs (gate_pass_id, vehicle_id, event, result, reason, odometer, scanned_by)
       VALUES (?, ?, 'rejected', 'invalid', ?, ?, ?)`,
      [pass?.id ?? null, pass?.vehicle_id ?? null, reason, odometer, req.user.id]
    );
    return res.json({ valid: false, reason, pass: pass ? summarize(pass) : null });
  };

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return reject(err.name === 'TokenExpiredError' ? 'expired' : 'invalid');
  }
  if (payload.typ !== 'gate_pass') return reject('invalid');

  const [rows] = await pool.query(`${PASS_SELECT} WHERE gp.id = ? AND gp.code = ?`, [payload.gp, payload.code]);
  const pass = rows[0];
  if (!pass || pass.token !== token) return reject('not_found');

  if (pass.status === 'revoked') return reject('revoked', pass);
  if (pass.status === 'completed') return reject('already_used', pass);
  if (pass.status === 'expired') return reject('expired', pass);

  const now = new Date();
  let event;

  if (pass.status === 'active') {
    if (now > new Date(pass.expires_at)) {
      await pool.query("UPDATE gate_passes SET status = 'expired' WHERE id = ? AND status = 'active'", [pass.id]);
      return reject('expired', pass);
    }
    if (now < new Date(pass.valid_from)) return reject('not_yet_valid', pass);
    if (['under_maintenance', 'out_of_service'].includes(pass.vehicle_status)) return reject('vehicle_blocked', pass);
    if (odometer < Number(pass.current_odometer)) return reject('odometer_lower', pass);

    await withTransaction(async (conn) => {
      const [u] = await conn.query(
        "UPDATE gate_passes SET status = 'exited', exit_time = NOW(), exit_odometer = ?, exit_scanned_by = ? WHERE id = ? AND status = 'active'",
        [odometer, req.user.id, pass.id]
      );
      if (!u.affectedRows) throw httpError(409, 'errors.invalidState');
      await startTrip(conn, pass.trip_id, odometer);
      await conn.query(
        `INSERT INTO gate_logs (gate_pass_id, vehicle_id, event, result, reason, odometer, scanned_by)
         VALUES (?, ?, 'exit', 'valid', NULL, ?, ?)`,
        [pass.id, pass.vehicle_id, odometer, req.user.id]
      );
    });
    event = 'exit';
  } else {
    if (odometer < Number(pass.exit_odometer ?? 0)) return reject('odometer_lower', pass);

    await withTransaction(async (conn) => {
      const [u] = await conn.query(
        "UPDATE gate_passes SET status = 'completed', entry_time = NOW(), entry_odometer = ?, entry_scanned_by = ? WHERE id = ? AND status = 'exited'",
        [odometer, req.user.id, pass.id]
      );
      if (!u.affectedRows) throw httpError(409, 'errors.invalidState');
      await completeTrip(conn, pass.trip_id, { endOdometer: odometer });
      await conn.query(
        `INSERT INTO gate_logs (gate_pass_id, vehicle_id, event, result, reason, odometer, scanned_by)
         VALUES (?, ?, 'entry', 'valid', NULL, ?, ?)`,
        [pass.id, pass.vehicle_id, odometer, req.user.id]
      );
    });
    event = 'entry';
  }

  const [fresh] = await pool.query(`${PASS_SELECT} WHERE gp.id = ?`, [pass.id]);
  res.locals.audit = { action: 'UPDATE', entity: 'gate_pass', entityId: pass.id, newValues: { event, odometer } };
  res.json({ valid: true, event, pass: summarize(fresh[0]) });
});

export const todaySummary = asyncHandler(async (req, res) => {
  const [[counts]] = await pool.query(
    `SELECT COALESCE(SUM(event = 'exit' AND result = 'valid'), 0) AS exits,
            COALESCE(SUM(event = 'entry' AND result = 'valid'), 0) AS entries,
            COALESCE(SUM(result = 'invalid'), 0) AS rejected
     FROM gate_logs WHERE DATE(created_at) = CURDATE()`
  );
  const [[out]] = await pool.query("SELECT COUNT(*) AS n FROM gate_passes WHERE status = 'exited'");
  const [logs] = await pool.query(
    `SELECT gl.*, v.plate_number, gp.code AS pass_code, u.full_name AS scanned_by_name
     FROM gate_logs gl
     LEFT JOIN vehicles v ON v.id = gl.vehicle_id
     LEFT JOIN gate_passes gp ON gp.id = gl.gate_pass_id
     LEFT JOIN users u ON u.id = gl.scanned_by
     WHERE DATE(gl.created_at) = CURDATE() ORDER BY gl.id DESC LIMIT 50`
  );
  res.json({
    exits: Number(counts.exits),
    entries: Number(counts.entries),
    rejected: Number(counts.rejected),
    vehicles_out: Number(out.n),
    logs,
  });
});

export const listLogs = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, event, result, from, to } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(v.plate_number LIKE ? OR gp.code LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (event) { where.push('gl.event = ?'); params.push(event); }
  if (result) { where.push('gl.result = ?'); params.push(result); }
  if (from) { where.push('gl.created_at >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('gl.created_at <= ?'); params.push(`${to} 23:59:59`); }

  const w = whereClause(where);
  const join = `FROM gate_logs gl
    LEFT JOIN vehicles v ON v.id = gl.vehicle_id
    LEFT JOIN gate_passes gp ON gp.id = gl.gate_pass_id
    LEFT JOIN users u ON u.id = gl.scanned_by`;

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${join} ${w}`, params);
  const [rows] = await pool.query(
    `SELECT gl.*, v.plate_number, gp.code AS pass_code, u.full_name AS scanned_by_name ${join} ${w}
     ORDER BY gl.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});

export const listPasses = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(gp.code LIKE ? OR v.plate_number LIKE ? OR tr.request_no LIKE ? OR u.full_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (status) { where.push('gp.status = ?'); params.push(status); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM gate_passes gp JOIN trips t ON t.id = gp.trip_id JOIN trip_requests tr ON tr.id = t.request_id
     JOIN vehicles v ON v.id = gp.vehicle_id JOIN drivers d ON d.id = gp.driver_id JOIN users u ON u.id = d.user_id ${w}`,
    params
  );
  const [rows] = await pool.query(
    `${PASS_SELECT} ${w} ORDER BY gp.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows.map((r) => ({ ...summarize(r), trip_id: r.trip_id, valid_from: r.valid_from, expires_at: r.expires_at })), Number(total), { page, limit }));
});

export const passForTrip = asyncHandler(async (req, res) => {
  const tripId = Number(req.params.tripId);
  const [rows] = await pool.query(`${PASS_SELECT} WHERE gp.trip_id = ?`, [tripId]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const pass = rows[0];

  if (req.user.role === 'driver') {
    const [d] = await pool.query('SELECT id FROM drivers WHERE user_id = ?', [req.user.id]);
    if (!d.length || d[0].id !== pass.driver_id) throw httpError(403, 'errors.forbidden');
  } else if (req.user.role === 'department_head' && pass.requester_id !== req.user.id) {
    throw httpError(403, 'errors.forbidden');
  }

  res.json({
    pass: {
      ...summarize(pass),
      token: pass.token,
      valid_from: pass.valid_from,
      expires_at: pass.expires_at,
      trip_date: pass.trip_date,
      return_date: pass.return_date,
    },
  });
});

export const revokePass = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [r] = await pool.query("UPDATE gate_passes SET status = 'revoked' WHERE id = ? AND status = 'active'", [id]);
  if (!r.affectedRows) throw httpError(409, 'errors.invalidState');

  res.locals.audit = { action: 'UPDATE', entity: 'gate_pass', entityId: id, oldValues: { status: 'active' }, newValues: { status: 'revoked' } };
  res.json({ message: 'ok' });
});