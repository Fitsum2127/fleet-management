import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { todayStr } from '../utils/dates.js';
import { formatNumber, tempNumber } from '../utils/numbering.js';
import { notifyRole, notifyUser } from '../utils/notify.js';
import { createGatePass } from '../services/tripService.js';

const PRIORITY_RANK = { normal: 0, high: 1, emergency: 2 };
const link = (id) => `/trip-requests/${id}`;

const BASE = `
  SELECT tr.*, u.full_name AS requester_name, u.phone AS requester_phone,
         dep.name AS department_name, dep.name_am AS department_name_am,
         v.plate_number, v.make AS vehicle_make, v.model AS vehicle_model,
         du.full_name AS driver_name, dr.user_id AS driver_user_id
  FROM trip_requests tr
  JOIN users u ON u.id = tr.requester_id
  LEFT JOIN departments dep ON dep.id = tr.department_id
  LEFT JOIN vehicles v ON v.id = tr.vehicle_id
  LEFT JOIN drivers dr ON dr.id = tr.driver_id
  LEFT JOIN users du ON du.id = dr.user_id`;

async function headedDepartments(userId) {
  const [rows] = await pool.query('SELECT id FROM departments WHERE head_user_id = ?', [userId]);
  return rows.map((r) => r.id);
}

async function scopeFor(user) {
  if (user.role === 'system_admin' || user.role === 'fleet_manager') return null;
  if (user.role === 'department_head') {
    const ids = await headedDepartments(user.id);
    if (ids.length) return { sql: '(tr.requester_id = ? OR tr.department_id IN (?))', params: [user.id, ids] };
    return { sql: 'tr.requester_id = ?', params: [user.id] };
  }
  if (user.role === 'driver') {
    const [d] = await pool.query('SELECT id FROM drivers WHERE user_id = ?', [user.id]);
    if (!d.length) return { sql: '1 = 0', params: [] };
    return { sql: 'tr.driver_id = ?', params: [d[0].id] };
  }
  return { sql: '1 = 0', params: [] };
}

async function loadRequest(user, id) {
  const scope = await scopeFor(user);
  const params = [id];
  let sql = `${BASE} WHERE tr.id = ?`;
  if (scope) {
    sql += ` AND ${scope.sql}`;
    params.push(...scope.params);
  }
  const [rows] = await pool.query(sql, params);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  return rows[0];
}

async function addApproval(conn, requestId, stage, decision, approverId, comment = null) {
  await conn.query(
    'INSERT INTO trip_approvals (request_id, stage, decision, approver_id, comment) VALUES (?, ?, ?, ?, ?)',
    [requestId, stage, decision, approverId, comment]
  );
}

function checkDates(b) {
  if (b.trip_date < todayStr()) throw httpError(400, 'errors.pastDate');
  if (b.return_date < b.trip_date) throw httpError(400, 'errors.returnBeforeDeparture');
  if (b.trip_date === b.return_date && b.return_time && b.return_time <= b.departure_time) {
    throw httpError(400, 'errors.returnBeforeDeparture');
  }
}

async function availableVehicles(conn, tr) {
  const [rows] = await conn.query(
    `SELECT v.id, v.plate_number, v.make, v.model, v.seats, v.vehicle_type, v.fuel_type, v.current_odometer
     FROM vehicles v
     WHERE v.status = 'available' AND v.seats >= ?
       AND NOT EXISTS (
         SELECT 1 FROM trip_requests x
         WHERE x.vehicle_id = v.id AND x.id <> ? AND x.status IN ('assigned', 'in_progress')
           AND x.trip_date <= ? AND x.return_date >= ?)
     ORDER BY v.seats ASC, v.plate_number`,
    [tr.passenger_count, tr.id, tr.return_date, tr.trip_date]
  );
  return rows;
}

async function availableDrivers(conn, tr) {
  const [rows] = await conn.query(
    `SELECT d.id, u.full_name, d.license_number, d.license_grade, d.license_expiry, d.assigned_vehicle_id
     FROM drivers d
     JOIN users u ON u.id = d.user_id
     WHERE d.status = 'active' AND u.is_active = 1 AND d.license_expiry >= ?
       AND NOT EXISTS (
         SELECT 1 FROM driver_leaves l
         WHERE l.driver_id = d.id AND l.status = 'approved' AND l.start_date <= ? AND l.end_date >= ?)
       AND NOT EXISTS (
         SELECT 1 FROM trip_requests x
         WHERE x.driver_id = d.id AND x.id <> ? AND x.status IN ('assigned', 'in_progress')
           AND x.trip_date <= ? AND x.return_date >= ?)
     ORDER BY (d.assigned_vehicle_id = ?) DESC, u.full_name`,
    [tr.return_date, tr.return_date, tr.trip_date, tr.id, tr.return_date, tr.trip_date, tr.vehicle_id || 0]
  );
  return rows;
}

async function costPerKm() {
  const [[row]] = await pool.query(
    `SELECT SUM(total_cost) AS cost, SUM(km_since_last) AS km FROM fuel_logs
     WHERE km_since_last > 0 AND fuel_date >= DATE_SUB(NOW(), INTERVAL 90 DAY)`
  );
  if (!row.km || Number(row.km) === 0) return 25;
  return Math.round((Number(row.cost) / Number(row.km)) * 100) / 100;
}

export const listRequests = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, priority, trip_type, department_id, from, to } = req.query;
  const where = [];
  const params = [];

  const scope = await scopeFor(req.user);
  if (scope) {
    where.push(scope.sql);
    params.push(...scope.params);
  }
  if (q) {
    where.push('(tr.request_no LIKE ? OR tr.destination LIKE ? OR tr.purpose LIKE ? OR u.full_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (status) { where.push('tr.status = ?'); params.push(status); }
  if (priority) { where.push('tr.priority = ?'); params.push(priority); }
  if (trip_type) { where.push('tr.trip_type = ?'); params.push(trip_type); }
  if (department_id) { where.push('tr.department_id = ?'); params.push(department_id); }
  if (from) { where.push('tr.trip_date >= ?'); params.push(from); }
  if (to) { where.push('tr.trip_date <= ?'); params.push(to); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM trip_requests tr JOIN users u ON u.id = tr.requester_id ${w}`,
    params
  );
  const [rows] = await pool.query(
    `${BASE} ${w}
     ORDER BY (tr.priority = 'emergency' AND tr.status IN ('pending_dept_head', 'pending_fleet_manager')) DESC, tr.created_at DESC, tr.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});

export const requestStats = asyncHandler(async (req, res) => {
  const scope = await scopeFor(req.user);
  const w = scope ? `WHERE ${scope.sql}` : '';
  const and = scope ? `AND ${scope.sql}` : '';
  const params = scope ? scope.params : [];

  const [rows] = await pool.query(`SELECT tr.status, COUNT(*) AS count FROM trip_requests tr ${w} GROUP BY tr.status`, params);
  const byStatus = {};
  rows.forEach((r) => { byStatus[r.status] = Number(r.count); });
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);

  const [[emergency]] = await pool.query(
    `SELECT COUNT(*) AS n FROM trip_requests tr
     WHERE tr.priority = 'emergency' AND tr.status IN ('pending_dept_head', 'pending_fleet_manager') ${and}`,
    params
  );
  const [[active]] = await pool.query(
    `SELECT COUNT(*) AS n FROM trip_requests tr
     WHERE tr.status IN ('assigned', 'in_progress') AND CURDATE() BETWEEN tr.trip_date AND tr.return_date ${and}`,
    params
  );

  let pendingForMe = 0;
  if (req.user.role === 'fleet_manager' || req.user.role === 'system_admin') {
    pendingForMe = byStatus.pending_fleet_manager || 0;
  } else if (req.user.role === 'department_head') {
    const ids = await headedDepartments(req.user.id);
    if (ids.length) {
      const [[p]] = await pool.query(
        "SELECT COUNT(*) AS n FROM trip_requests WHERE status = 'pending_dept_head' AND department_id IN (?) AND requester_id <> ?",
        [ids, req.user.id]
      );
      pendingForMe = Number(p.n);
    }
  }

  res.json({
    total, byStatus, pendingForMe,
    emergency: Number(emergency.n),
    activeToday: Number(active.n),
  });
});

export const getRequest = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const request = await loadRequest(req.user, id);

  const [timeline] = await pool.query(
    `SELECT a.*, u.full_name AS approver_name, r.code AS approver_role
     FROM trip_approvals a
     LEFT JOIN users u ON u.id = a.approver_id
     LEFT JOIN roles r ON r.id = u.role_id
     WHERE a.request_id = ? ORDER BY a.id`,
    [id]
  );
  const [trips] = await pool.query('SELECT * FROM trips WHERE request_id = ?', [id]);
  const trip = trips[0] || null;

  let gatePass = null;
  if (trip) {
    const [passes] = await pool.query(
      `SELECT id, code, status, valid_from, expires_at, exit_time, entry_time, exit_odometer, entry_odometer
       FROM gate_passes WHERE trip_id = ?`,
      [trip.id]
    );
    gatePass = passes[0] || null;
  }

  let pooled = [];
  if (request.pool_group) {
    const [rows] = await pool.query(
      `SELECT tr.id, tr.request_no, tr.status, tr.passenger_count, u.full_name AS requester_name
       FROM trip_requests tr JOIN users u ON u.id = tr.requester_id
       WHERE tr.pool_group = ? AND tr.id <> ?`,
      [request.pool_group, id]
    );
    pooled = rows;
  }

  let headId = null;
  if (request.department_id) {
    const [[dep]] = await pool.query('SELECT head_user_id FROM departments WHERE id = ?', [request.department_id]);
    headId = dep?.head_user_id ?? null;
  }
  const isStaff = ['system_admin', 'fleet_manager'].includes(req.user.role);
  const open = ['pending_dept_head', 'pending_fleet_manager', 'assigned'].includes(request.status);

  res.json({
    request,
    timeline,
    trip,
    gate_pass: gatePass,
    pooled,
    permissions: {
      can_dept_decide: request.status === 'pending_dept_head' && headId === req.user.id && request.requester_id !== req.user.id,
      can_assign: isStaff && request.status === 'pending_fleet_manager',
      can_unassign: isStaff && request.status === 'assigned',
      can_edit: ['pending_dept_head', 'pending_fleet_manager'].includes(request.status) &&
        (request.requester_id === req.user.id || req.user.role === 'system_admin'),
      can_cancel: open && (request.requester_id === req.user.id || isStaff),
    },
  });
});

export const createRequest = asyncHandler(async (req, res) => {
  const b = req.body;
  if (!req.user.department_id) throw httpError(400, 'errors.noDepartment');
  checkDates(b);

  const emergency = b.priority === 'emergency';

  const created = await withTransaction(async (conn) => {
    const [[dept]] = await conn.query('SELECT id, head_user_id FROM departments WHERE id = ?', [req.user.department_id]);
    const isHead = dept?.head_user_id === req.user.id;
    const needsHead = !emergency && !!dept?.head_user_id && !isHead;
    const status = needsHead ? 'pending_dept_head' : 'pending_fleet_manager';

    const [r] = await conn.query(
      `INSERT INTO trip_requests
         (request_no, requester_id, department_id, origin, destination, purpose, trip_date, return_date,
          departure_time, return_time, passenger_count, passenger_names, trip_type, priority, status, estimated_km)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        tempNumber(), req.user.id, req.user.department_id, b.origin || 'Hawassa', b.destination.trim(), b.purpose.trim(),
        b.trip_date, b.return_date, b.departure_time, b.return_time || null, b.passenger_count,
        b.passenger_names || null, b.trip_type, b.priority || 'normal', status, b.estimated_km || null,
      ]
    );
    const requestNo = formatNumber('TR', r.insertId);
    await conn.query('UPDATE trip_requests SET request_no = ? WHERE id = ?', [requestNo, r.insertId]);
    await addApproval(conn, r.insertId, 'submitted', 'submitted', req.user.id);

    const params = { request_no: requestNo, destination: b.destination.trim(), requester: req.user.full_name };

    if (needsHead) {
      await notifyUser(dept.head_user_id, {
        title: 'notif.deptApprovalNeeded', message: 'notif.deptApprovalNeededMsg', link: link(r.insertId), params,
      }, conn);
    } else {
      const comment = emergency ? 'timeline.emergencySkip' : isHead ? 'timeline.headRequest' : 'timeline.noHead';
      await addApproval(conn, r.insertId, 'department_head', 'approved', isHead ? req.user.id : null, comment);
      await notifyRole('fleet_manager', {
        title: emergency ? 'notif.emergencyRequest' : 'notif.newTripRequest',
        message: emergency ? 'notif.emergencyRequestMsg' : 'notif.newTripRequestMsg',
        type: emergency ? 'danger' : 'info',
        link: link(r.insertId),
        params,
      }, conn);
    }
    return { id: r.insertId, request_no: requestNo, status };
  });

  res.locals.audit = {
    action: 'CREATE', entity: 'trip_request', entityId: created.id,
    newValues: { request_no: created.request_no, destination: b.destination, trip_date: b.trip_date, priority: b.priority || 'normal' },
  };
  res.status(201).json(created);
});

export const updateRequest = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM trip_requests WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const old = rows[0];

  if (old.requester_id !== req.user.id && req.user.role !== 'system_admin') throw httpError(403, 'errors.forbidden');
  if (!['pending_dept_head', 'pending_fleet_manager'].includes(old.status)) throw httpError(409, 'errors.invalidState');

  const b = req.body;
  checkDates(b);

  await pool.query(
    `UPDATE trip_requests
     SET origin = ?, destination = ?, purpose = ?, trip_date = ?, return_date = ?, departure_time = ?, return_time = ?,
         passenger_count = ?, passenger_names = ?, trip_type = ?, estimated_km = ?
     WHERE id = ?`,
    [
      b.origin || 'Hawassa', b.destination.trim(), b.purpose.trim(), b.trip_date, b.return_date, b.departure_time,
      b.return_time || null, b.passenger_count, b.passenger_names || null, b.trip_type, b.estimated_km || null, id,
    ]
  );

  res.locals.audit = {
    action: 'UPDATE', entity: 'trip_request', entityId: id,
    oldValues: { destination: old.destination, trip_date: old.trip_date, return_date: old.return_date, passenger_count: old.passenger_count },
    newValues: { destination: b.destination, trip_date: b.trip_date, return_date: b.return_date, passenger_count: b.passenger_count },
  };
  res.json({ message: 'ok' });
});

export const deptDecision = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { decision, comment } = req.body;
  if (decision === 'reject' && !comment) throw httpError(400, 'errors.reasonRequired');

  const outcome = await withTransaction(async (conn) => {
    const [[tr]] = await conn.query(
      `SELECT tr.*, d.head_user_id FROM trip_requests tr
       LEFT JOIN departments d ON d.id = tr.department_id WHERE tr.id = ? FOR UPDATE`,
      [id]
    );
    if (!tr) throw httpError(404, 'errors.notFound');
    if (tr.status !== 'pending_dept_head') throw httpError(409, 'errors.invalidState');
    if (tr.head_user_id !== req.user.id || tr.requester_id === req.user.id) throw httpError(403, 'errors.forbidden');

    const params = { request_no: tr.request_no, destination: tr.destination, requester: req.user.full_name };

    if (decision === 'approve') {
      await conn.query("UPDATE trip_requests SET status = 'pending_fleet_manager' WHERE id = ?", [id]);
      await addApproval(conn, id, 'department_head', 'approved', req.user.id, comment || null);
      await notifyRole('fleet_manager', {
        title: 'notif.newTripRequest', message: 'notif.newTripRequestMsg', link: link(id), params,
      }, conn);
      await notifyUser(tr.requester_id, {
        title: 'notif.tripApprovedByHead', message: 'notif.tripApprovedByHeadMsg', type: 'success', link: link(id), params,
      }, conn);
    } else {
      await conn.query("UPDATE trip_requests SET status = 'rejected', rejection_reason = ? WHERE id = ?", [comment, id]);
      await addApproval(conn, id, 'department_head', 'rejected', req.user.id, comment);
      await notifyUser(tr.requester_id, {
        title: 'notif.tripRejected', message: 'notif.tripRejectedMsg', type: 'danger', link: link(id), params,
      }, conn);
    }
    return tr.status;
  });

  res.locals.audit = {
    action: decision === 'approve' ? 'APPROVE' : 'REJECT', entity: 'trip_request', entityId: id,
    oldValues: { status: outcome },
    newValues: { status: decision === 'approve' ? 'pending_fleet_manager' : 'rejected', comment: comment || null },
  };
  res.json({ message: 'ok' });
});

export const fleetReject = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { comment } = req.body;

  await withTransaction(async (conn) => {
    const [[tr]] = await conn.query('SELECT * FROM trip_requests WHERE id = ? FOR UPDATE', [id]);
    if (!tr) throw httpError(404, 'errors.notFound');
    if (tr.status !== 'pending_fleet_manager') throw httpError(409, 'errors.invalidState');

    await conn.query("UPDATE trip_requests SET status = 'rejected', rejection_reason = ? WHERE id = ?", [comment, id]);
    await addApproval(conn, id, 'fleet_manager', 'rejected', req.user.id, comment);
    await notifyUser(tr.requester_id, {
      title: 'notif.tripRejected', message: 'notif.tripRejectedMsg', type: 'danger', link: link(id),
      params: { request_no: tr.request_no, destination: tr.destination },
    }, conn);
  });

  res.locals.audit = {
    action: 'REJECT', entity: 'trip_request', entityId: id,
    oldValues: { status: 'pending_fleet_manager' }, newValues: { status: 'rejected', comment },
  };
  res.json({ message: 'ok' });
});

export const getAvailability = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM trip_requests WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const [vehicles, drivers] = await Promise.all([availableVehicles(pool, rows[0]), availableDrivers(pool, rows[0])]);
  res.json({ vehicles, drivers });
});

export const assignRequest = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const vehicleId = Number(req.body.vehicle_id);
  const driverId = Number(req.body.driver_id);

  const result = await withTransaction(async (conn) => {
    const [[tr]] = await conn.query('SELECT * FROM trip_requests WHERE id = ? FOR UPDATE', [id]);
    if (!tr) throw httpError(404, 'errors.notFound');
    if (tr.status !== 'pending_fleet_manager') throw httpError(409, 'errors.invalidState');

    await conn.query('SELECT id FROM vehicles WHERE id = ? FOR UPDATE', [vehicleId]);
    await conn.query('SELECT id FROM drivers WHERE id = ? FOR UPDATE', [driverId]);

    const vehicles = await availableVehicles(conn, tr);
    if (!vehicles.some((v) => v.id === vehicleId)) throw httpError(409, 'errors.vehicleUnavailable');
    const drivers = await availableDrivers(conn, { ...tr, vehicle_id: vehicleId });
    if (!drivers.some((d) => d.id === driverId)) throw httpError(409, 'errors.driverUnavailable');

    await conn.query(
      "UPDATE trip_requests SET status = 'assigned', vehicle_id = ?, driver_id = ?, rejection_reason = NULL WHERE id = ?",
      [vehicleId, driverId, id]
    );
    const [t] = await conn.query(
      "INSERT INTO trips (request_id, vehicle_id, driver_id, status) VALUES (?, ?, ?, 'scheduled')",
      [id, vehicleId, driverId]
    );
    const pass = await createGatePass(conn, {
      tripId: t.insertId, vehicleId, driverId, tripDate: tr.trip_date, returnDate: tr.return_date,
    });
    await addApproval(conn, id, 'fleet_manager', 'assigned', req.user.id, req.body.comment || null);

    const [[vehicle]] = await conn.query('SELECT plate_number FROM vehicles WHERE id = ?', [vehicleId]);
    const [[driver]] = await conn.query('SELECT user_id FROM drivers WHERE id = ?', [driverId]);
    const params = { request_no: tr.request_no, destination: tr.destination, plate: vehicle.plate_number, date: tr.trip_date };

    await notifyUser(tr.requester_id, {
      title: 'notif.tripAssigned', message: 'notif.tripAssignedMsg', type: 'success', link: link(id), params,
    }, conn);
    await notifyUser(driver.user_id, {
      title: 'notif.tripAssignedDriver', message: 'notif.tripAssignedDriverMsg', type: 'info', link: `/trips/${t.insertId}`, params,
    }, conn);

    return { trip_id: t.insertId, gate_pass_code: pass.code };
  });

  res.locals.audit = {
    action: 'APPROVE', entity: 'trip_request', entityId: id,
    oldValues: { status: 'pending_fleet_manager' },
    newValues: { status: 'assigned', vehicle_id: vehicleId, driver_id: driverId },
  };
  res.json(result);
});

export const unassignRequest = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  await withTransaction(async (conn) => {
    const [[tr]] = await conn.query('SELECT * FROM trip_requests WHERE id = ? FOR UPDATE', [id]);
    if (!tr) throw httpError(404, 'errors.notFound');
    if (tr.status !== 'assigned') throw httpError(409, 'errors.invalidState');

    const [deleted] = await conn.query("DELETE FROM trips WHERE request_id = ? AND status = 'scheduled'", [id]);
    if (!deleted.affectedRows) throw httpError(409, 'errors.invalidState');

    await conn.query(
      "UPDATE trip_requests SET status = 'pending_fleet_manager', vehicle_id = NULL, driver_id = NULL WHERE id = ?",
      [id]
    );
    await addApproval(conn, id, 'fleet_manager', 'rejected', req.user.id, 'timeline.unassigned');
    await notifyUser(tr.requester_id, {
      title: 'notif.tripUnassigned', message: 'notif.tripUnassignedMsg', type: 'warning', link: link(id),
      params: { request_no: tr.request_no },
    }, conn);
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'trip_request', entityId: id,
    oldValues: { status: 'assigned' }, newValues: { status: 'pending_fleet_manager' },
  };
  res.json({ message: 'ok' });
});

export const cancelRequest = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const isStaff = ['system_admin', 'fleet_manager'].includes(req.user.role);

  const oldStatus = await withTransaction(async (conn) => {
    const [[tr]] = await conn.query('SELECT * FROM trip_requests WHERE id = ? FOR UPDATE', [id]);
    if (!tr) throw httpError(404, 'errors.notFound');
    if (tr.requester_id !== req.user.id && !isStaff) throw httpError(403, 'errors.forbidden');
    if (!['pending_dept_head', 'pending_fleet_manager', 'assigned'].includes(tr.status)) throw httpError(409, 'errors.invalidState');

    if (tr.status === 'assigned') {
      await conn.query(
        "UPDATE gate_passes gp JOIN trips t ON t.id = gp.trip_id SET gp.status = 'revoked' WHERE t.request_id = ? AND gp.status = 'active'",
        [id]
      );
      await conn.query("UPDATE trips SET status = 'cancelled' WHERE request_id = ? AND status = 'scheduled'", [id]);
      const [[driver]] = await conn.query('SELECT user_id FROM drivers WHERE id = ?', [tr.driver_id]);
      if (driver) {
        await notifyUser(driver.user_id, {
          title: 'notif.tripCancelled', message: 'notif.tripCancelledMsg', type: 'warning', link: '/trips',
          params: { request_no: tr.request_no },
        }, conn);
      }
    }
    await conn.query("UPDATE trip_requests SET status = 'cancelled', rejection_reason = ? WHERE id = ?", [req.body.comment || null, id]);
    return tr.status;
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'trip_request', entityId: id,
    oldValues: { status: oldStatus }, newValues: { status: 'cancelled', comment: req.body.comment || null },
  };
  res.json({ message: 'ok' });
});

export const poolSuggestions = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT tr.id, tr.request_no, tr.destination, tr.trip_date, tr.return_date, tr.departure_time,
            tr.passenger_count, tr.estimated_km, tr.priority,
            u.full_name AS requester_name, dep.name AS department_name, dep.name_am AS department_name_am
     FROM trip_requests tr
     JOIN users u ON u.id = tr.requester_id
     LEFT JOIN departments dep ON dep.id = tr.department_id
     WHERE tr.status = 'pending_fleet_manager' AND tr.pool_group IS NULL
     ORDER BY tr.trip_date, tr.id`
  );
  const [[cap]] = await pool.query("SELECT COALESCE(MAX(seats), 0) AS max_seats FROM vehicles WHERE status = 'available'");
  const perKm = await costPerKm();

  const groups = new Map();
  rows.forEach((r) => {
    const key = r.destination.trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  });

  const data = [];
  for (const list of groups.values()) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        if (a.trip_date > b.return_date || b.trip_date > a.return_date) continue;
        const totalPassengers = a.passenger_count + b.passenger_count;
        if (totalPassengers > Number(cap.max_seats)) continue;

        const kms = [a.estimated_km, b.estimated_km].filter(Boolean).map(Number);
        const km = kms.length ? Math.min(...kms) : null;
        data.push({
          destination: a.destination,
          total_passengers: totalPassengers,
          overlap_start: a.trip_date > b.trip_date ? a.trip_date : b.trip_date,
          overlap_end: a.return_date < b.return_date ? a.return_date : b.return_date,
          estimated_km: km,
          cost_per_km: perKm,
          estimated_saving: km ? Math.round(km * perKm * 100) / 100 : null,
          requests: [a, b],
        });
      }
    }
  }
  res.json({ data });
});

export const acceptPool = asyncHandler(async (req, res) => {
  const ids = [...new Set((req.body.request_ids || []).map(Number))];
  if (ids.length !== 2) throw httpError(400, 'errors.validation');

  const result = await withTransaction(async (conn) => {
    const [rows] = await conn.query('SELECT * FROM trip_requests WHERE id IN (?) FOR UPDATE', [ids]);
    if (rows.length !== 2) throw httpError(404, 'errors.notFound');
    if (rows.some((r) => r.status !== 'pending_fleet_manager' || r.pool_group)) throw httpError(409, 'errors.invalidState');

    const [a, b] = rows.sort((x, y) => (x.trip_date === y.trip_date ? x.id - y.id : x.trip_date < y.trip_date ? -1 : 1));
    const sameDestination = a.destination.trim().toLowerCase() === b.destination.trim().toLowerCase();
    if (!sameDestination || a.trip_date > b.return_date || b.trip_date > a.return_date) throw httpError(400, 'errors.poolNotPossible');

    const total = a.passenger_count + b.passenger_count;
    const [[cap]] = await conn.query("SELECT COALESCE(MAX(seats), 0) AS max_seats FROM vehicles WHERE status = 'available'");
    if (total > Number(cap.max_seats)) throw httpError(400, 'errors.noVehicleForPool');

    const later = b.return_date > a.return_date || (b.return_date === a.return_date && (b.return_time || '') > (a.return_time || '')) ? b : a;
    const group = `POOL-${a.id}-${b.id}`;
    const names = [a.passenger_names, b.passenger_names].filter(Boolean).join('\n');
    const priority = PRIORITY_RANK[a.priority] >= PRIORITY_RANK[b.priority] ? a.priority : b.priority;
    const km = Math.max(Number(a.estimated_km || 0), Number(b.estimated_km || 0)) || null;

    await conn.query(
      `UPDATE trip_requests
       SET passenger_count = ?, passenger_names = ?, return_date = ?, return_time = ?, estimated_km = ?, priority = ?, pool_group = ?
       WHERE id = ?`,
      [total, names || null, later.return_date, later.return_time, km, priority, group, a.id]
    );
    await conn.query(
      "UPDATE trip_requests SET status = 'cancelled', pool_group = ?, rejection_reason = ? WHERE id = ?",
      [group, `Merged into ${a.request_no}`, b.id]
    );
    await addApproval(conn, a.id, 'fleet_manager', 'approved', req.user.id, 'timeline.pooledPrimary');
    await addApproval(conn, b.id, 'fleet_manager', 'approved', req.user.id, 'timeline.pooledSecondary');

    await notifyUser(a.requester_id, {
      title: 'notif.poolMergedPrimary', message: 'notif.poolMergedPrimaryMsg', type: 'info', link: link(a.id),
      params: { request_no: a.request_no, other: b.request_no },
    }, conn);
    await notifyUser(b.requester_id, {
      title: 'notif.poolMerged', message: 'notif.poolMergedMsg', type: 'info', link: link(b.id),
      params: { request_no: b.request_no, primary: a.request_no },
    }, conn);

    return { primary_id: a.id, secondary_id: b.id, pool_group: group };
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'trip_request', entityId: result.primary_id,
    newValues: { pool_group: result.pool_group, merged: result.secondary_id },
  };
  res.json(result);
});