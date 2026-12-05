import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { tempNumber, formatNumber } from '../utils/numbering.js';
import { notifyRole, notifyUser } from '../utils/notify.js';
import { publicPath, removeFile } from '../middleware/upload.js';
import { driverOf } from '../utils/driverLookup.js';
import { flag, num } from '../utils/values.js';
import { todayStr } from '../utils/dates.js';
import { checkBudget } from '../services/budgetService.js';
import {
  isOpen, releaseAssignments, releaseVehicleIfClear, recomputeCosts, serviceState,
} from '../services/maintenanceService.js';
import { consumePartForWorkOrder, adjustStock } from '../services/stockService.js';

const BASE = `
  SELECT w.*, v.plate_number, v.make, v.model, v.current_odometer,
         m.full_name AS mechanic_name, rp.full_name AS reporter_name, ve.name AS vendor_name
  FROM work_orders w
  JOIN vehicles v ON v.id = w.vehicle_id
  LEFT JOIN users m ON m.id = w.mechanic_id
  LEFT JOIN users rp ON rp.id = w.reported_by
  LEFT JOIN vendors ve ON ve.id = w.vendor_id`;

const COUNT = `
  SELECT COUNT(*) AS total
  FROM work_orders w
  JOIN vehicles v ON v.id = w.vehicle_id
  LEFT JOIN users m ON m.id = w.mechanic_id`;

const ORDER = `ORDER BY w.status IN ('completed', 'cancelled'), FIELD(w.priority, 'urgent', 'high', 'normal', 'low'), w.id DESC`;

const decorate = (w) => ({ ...w, is_external: !!w.is_external });
const link = (id) => `/maintenance/${id}`;

export const listWorkOrders = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, status, vehicle_id, order_type, priority, mechanic_id, finance_status, open, from, to } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(w.wo_no LIKE ? OR w.title LIKE ? OR v.plate_number LIKE ? OR m.full_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (status) { where.push('w.status = ?'); params.push(status); }
  if (open === '1') where.push("w.status IN ('reported', 'in_garage', 'waiting_parts')");
  if (vehicle_id) { where.push('w.vehicle_id = ?'); params.push(vehicle_id); }
  if (order_type) { where.push('w.order_type = ?'); params.push(order_type); }
  if (priority) { where.push('w.priority = ?'); params.push(priority); }
  if (mechanic_id) { where.push('w.mechanic_id = ?'); params.push(mechanic_id); }
  if (finance_status) { where.push('w.finance_status = ?'); params.push(finance_status); }
  if (from) { where.push('w.opened_at >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('w.opened_at <= ?'); params.push(`${to} 23:59:59`); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`${COUNT} ${w}`, params);
  const [rows] = await pool.query(`${BASE} ${w} ${ORDER} LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json(paged(rows.map(decorate), Number(total), { page, limit }));
});

export const myReports = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM work_orders WHERE reported_by = ?', [req.user.id]);
  const [rows] = await pool.query(`${BASE} WHERE w.reported_by = ? ORDER BY w.id DESC LIMIT ? OFFSET ?`, [req.user.id, limit, offset]);
  res.json(paged(rows.map(decorate), Number(total), { page, limit }));
});

export const getWorkOrder = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query(`${BASE} WHERE w.id = ?`, [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const [parts] = await pool.query(
    `SELECT wp.*, p.part_no, p.name AS part_name, p.unit
     FROM work_order_parts wp JOIN spare_parts p ON p.id = wp.part_id
     WHERE wp.work_order_id = ? ORDER BY wp.id`,
    [id]
  );
  const [quotes] = await pool.query(
    `SELECT q.*, ve.name AS vendor_name, ve.phone AS vendor_phone
     FROM vendor_quotes q JOIN vendors ve ON ve.id = q.vendor_id
     WHERE q.work_order_id = ? ORDER BY q.amount ASC`,
    [id]
  );
  res.json({
    work_order: decorate(rows[0]),
    parts,
    quotes: quotes.map((q) => ({ ...q, is_approved: !!q.is_approved })),
  });
});

export const createWorkOrder = asyncHandler(async (req, res) => {
  const b = req.body;
  const photo = publicPath('maintenance', req.file);

  try {
    const created = await withTransaction(async (conn) => {
      const [[vehicle]] = await conn.query(
        'SELECT id, plate_number, status, current_odometer FROM vehicles WHERE id = ? FOR UPDATE',
        [b.vehicle_id]
      );
      if (!vehicle) throw httpError(404, 'errors.notFound');
      if (vehicle.status === 'in_use') throw httpError(409, 'errors.vehicleInUse');

      if (b.schedule_id) {
        const [s] = await conn.query('SELECT id FROM maintenance_schedules WHERE id = ? AND vehicle_id = ?', [b.schedule_id, vehicle.id]);
        if (!s.length) throw httpError(400, 'errors.validation');
      }

      const mechanicId = b.mechanic_id ? Number(b.mechanic_id) : req.user.role === 'mechanic' ? req.user.id : null;
      const [ins] = await conn.query(
        `INSERT INTO work_orders
           (wo_no, vehicle_id, reported_by, mechanic_id, schedule_id, order_type, title, description, photo, priority, odometer)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tempNumber(), vehicle.id, req.user.id, mechanicId, b.schedule_id || null, b.order_type,
          b.title.trim(), b.description || null, photo, b.priority || 'normal', num(b.odometer, Number(vehicle.current_odometer)),
        ]
      );
      const woNo = formatNumber('WO', ins.insertId);
      await conn.query('UPDATE work_orders SET wo_no = ? WHERE id = ?', [woNo, ins.insertId]);

      if (vehicle.status !== 'under_maintenance') {
        await conn.query("UPDATE vehicles SET status = 'under_maintenance' WHERE id = ?", [vehicle.id]);
        await releaseAssignments(conn, vehicle.id, vehicle.plate_number);
      }

      if (req.user.role !== 'mechanic') {
        await notifyRole('mechanic', {
          title: 'notif.newWorkOrder', message: 'notif.newWorkOrderMsg', type: 'info', link: link(ins.insertId),
          params: { wo_no: woNo, plate: vehicle.plate_number },
        }, conn);
      }
      return { id: ins.insertId, wo_no: woNo };
    });

    res.locals.audit = {
      action: 'CREATE', entity: 'work_order', entityId: created.id,
      newValues: { wo_no: created.wo_no, vehicle_id: Number(b.vehicle_id), order_type: b.order_type, title: b.title },
    };
    res.status(201).json(created);
  } catch (err) {
    removeFile(photo);
    throw err;
  }
});

export const createBreakdown = asyncHandler(async (req, res) => {
  const b = req.body;
  const photo = publicPath('maintenance', req.file);

  try {
    const driver = await driverOf(req.user.id);
    const vehicleId = Number(b.vehicle_id);
    if (vehicleId !== driver.assigned_vehicle_id) {
      const [t] = await pool.query(
        "SELECT id FROM trips WHERE driver_id = ? AND vehicle_id = ? AND status IN ('scheduled', 'in_progress') LIMIT 1",
        [driver.id, vehicleId]
      );
      if (!t.length) throw httpError(403, 'errors.forbidden');
    }

    const created = await withTransaction(async (conn) => {
      const [[vehicle]] = await conn.query(
        'SELECT id, plate_number, status, current_odometer FROM vehicles WHERE id = ? FOR UPDATE',
        [vehicleId]
      );
      if (!vehicle) throw httpError(404, 'errors.notFound');

      const [ins] = await conn.query(
        `INSERT INTO work_orders
           (wo_no, vehicle_id, reported_by, order_type, title, description, photo, status, priority, odometer)
         VALUES (?, ?, ?, 'breakdown', ?, ?, ?, 'reported', 'urgent', ?)`,
        [
          tempNumber(), vehicle.id, req.user.id, b.title.trim(), b.description || null, photo,
          num(b.odometer, Number(vehicle.current_odometer)),
        ]
      );
      const woNo = formatNumber('WO', ins.insertId);
      await conn.query('UPDATE work_orders SET wo_no = ? WHERE id = ?', [woNo, ins.insertId]);

      await conn.query("UPDATE vehicles SET status = 'under_maintenance' WHERE id = ?", [vehicle.id]);
      await releaseAssignments(conn, vehicle.id, vehicle.plate_number);

      const payload = {
        title: 'notif.breakdownReported', message: 'notif.breakdownReportedMsg', type: 'danger', link: link(ins.insertId),
        params: { plate: vehicle.plate_number, driver: req.user.full_name, wo_no: woNo },
      };
      await notifyRole('fleet_manager', payload, conn);
      await notifyRole('mechanic', payload, conn);
      return { id: ins.insertId, wo_no: woNo };
    });

    res.locals.audit = {
      action: 'CREATE', entity: 'work_order', entityId: created.id,
      newValues: { wo_no: created.wo_no, vehicle_id: vehicleId, order_type: 'breakdown', title: b.title },
    };
    res.status(201).json(created);
  } catch (err) {
    removeFile(photo);
    throw err;
  }
});

export const updateWorkOrder = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;

  const result = await withTransaction(async (conn) => {
    const [[old]] = await conn.query('SELECT * FROM work_orders WHERE id = ? FOR UPDATE', [id]);
    if (!old) throw httpError(404, 'errors.notFound');
    if (!isOpen(old.status)) throw httpError(409, 'errors.invalidState');

    const labor = num(b.labor_cost, Number(old.labor_cost));
    const external = num(b.external_cost, Number(old.external_cost));
    const isExternal = flag(b.is_external, old.is_external);
    const vendorId = b.vendor_id === undefined ? old.vendor_id : b.vendor_id ? Number(b.vendor_id) : null;
    const mechanicId = b.mechanic_id === undefined ? old.mechanic_id : b.mechanic_id ? Number(b.mechanic_id) : null;

    let finance = old.finance_status;
    if (external !== Number(old.external_cost) || isExternal !== Number(old.is_external)) {
      finance = isExternal && external > 0 ? 'pending' : 'not_required';
    }

    await conn.query(
      `UPDATE work_orders
       SET title = ?, description = ?, priority = ?, mechanic_id = ?, odometer = ?, vendor_id = ?, is_external = ?,
           labor_cost = ?, external_cost = ?, finance_status = ?, total_cost = ? + parts_cost + ?
       WHERE id = ?`,
      [
        b.title ? b.title.trim() : old.title, b.description ?? old.description, b.priority || old.priority, mechanicId,
        num(b.odometer, Number(old.odometer)), vendorId, isExternal, labor, external, finance, labor, external, id,
      ]
    );

    if (finance === 'pending' && old.finance_status !== 'pending') {
      await notifyRole('finance', {
        title: 'notif.financeApprovalNeeded', message: 'notif.financeApprovalNeededMsg', type: 'info', link: link(id),
        params: { wo_no: old.wo_no, amount: external },
      }, conn);
    }
    return { old, labor, external, finance };
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'work_order', entityId: id,
    oldValues: { labor_cost: result.old.labor_cost, external_cost: result.old.external_cost, finance_status: result.old.finance_status, priority: result.old.priority },
    newValues: { labor_cost: result.labor, external_cost: result.external, finance_status: result.finance, priority: b.priority || result.old.priority },
  };
  res.json({ message: 'ok' });
});

export const setWorkOrderStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const status = req.body.status;

  const old = await withTransaction(async (conn) => {
    const [[wo]] = await conn.query('SELECT * FROM work_orders WHERE id = ? FOR UPDATE', [id]);
    if (!wo) throw httpError(404, 'errors.notFound');
    if (!isOpen(wo.status)) throw httpError(409, 'errors.invalidState');

    const mechanicId = wo.mechanic_id || (req.user.role === 'mechanic' ? req.user.id : null);
    await conn.query('UPDATE work_orders SET status = ?, mechanic_id = ? WHERE id = ?', [status, mechanicId, id]);

    if (status === 'cancelled') await releaseVehicleIfClear(conn, wo.vehicle_id);

    if (wo.reported_by && wo.reported_by !== req.user.id) {
      await notifyUser(wo.reported_by, {
        title: 'notif.workOrderStatus', message: 'notif.workOrderStatusMsg', type: 'info', link: link(id),
        params: { wo_no: wo.wo_no, status },
      }, conn);
    }
    return wo.status;
  });

  res.locals.audit = { action: 'UPDATE', entity: 'work_order', entityId: id, oldValues: { status: old }, newValues: { status } };
  res.json({ message: 'ok' });
});

export const addPart = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const partId = Number(req.body.part_id);
  const quantity = Number(req.body.quantity);

  const out = await withTransaction((conn) =>
    consumePartForWorkOrder(conn, { workOrderId: id, partId, quantity, userId: req.user.id })
  );

  res.locals.audit = { action: 'CREATE', entity: 'work_order_part', entityId: out.id, newValues: { work_order_id: id, part_id: partId, quantity } };
  res.status(201).json(out);
});

export const removePart = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const rowId = Number(req.params.rowId);

  const row = await withTransaction(async (conn) => {
    const [[wo]] = await conn.query('SELECT id, status, wo_no FROM work_orders WHERE id = ? FOR UPDATE', [id]);
    if (!wo) throw httpError(404, 'errors.notFound');
    if (!isOpen(wo.status)) throw httpError(409, 'errors.invalidState');

    const [[wp]] = await conn.query('SELECT * FROM work_order_parts WHERE id = ? AND work_order_id = ?', [rowId, id]);
    if (!wp) throw httpError(404, 'errors.notFound');

    await adjustStock(conn, {
      partId: wp.part_id, delta: Number(wp.quantity), refType: 'work_order', refId: id,
      note: `Returned from ${wo.wo_no}`, userId: req.user.id,
    });
    await conn.query('DELETE FROM work_order_parts WHERE id = ?', [rowId]);
    await recomputeCosts(conn, id);
    return wp;
  });

  res.locals.audit = {
    action: 'DELETE', entity: 'work_order_part', entityId: rowId,
    oldValues: { work_order_id: id, part_id: row.part_id, quantity: row.quantity },
  };
  res.json({ message: 'ok' });
});

export const addQuote = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;

  const [rows] = await pool.query('SELECT status FROM work_orders WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  if (!isOpen(rows[0].status)) throw httpError(409, 'errors.invalidState');

  const [r] = await pool.query(
    `INSERT INTO vendor_quotes (work_order_id, vendor_id, amount, details, warranty_start, warranty_end)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [id, b.vendor_id, b.amount, b.details || null, b.warranty_start || null, b.warranty_end || null]
  );
  res.locals.audit = {
    action: 'CREATE', entity: 'vendor_quote', entityId: r.insertId,
    newValues: { work_order_id: id, vendor_id: Number(b.vendor_id), amount: Number(b.amount) },
  };
  res.status(201).json({ id: r.insertId });
});

export const approveQuote = asyncHandler(async (req, res) => {
  const quoteId = Number(req.params.quoteId);

  const quote = await withTransaction(async (conn) => {
    const [[q]] = await conn.query('SELECT * FROM vendor_quotes WHERE id = ? FOR UPDATE', [quoteId]);
    if (!q) throw httpError(404, 'errors.notFound');

    const [[wo]] = await conn.query('SELECT * FROM work_orders WHERE id = ? FOR UPDATE', [q.work_order_id]);
    if (!isOpen(wo.status)) throw httpError(409, 'errors.invalidState');

    await conn.query('UPDATE vendor_quotes SET is_approved = 0 WHERE work_order_id = ?', [q.work_order_id]);
    await conn.query('UPDATE vendor_quotes SET is_approved = 1 WHERE id = ?', [quoteId]);
    await conn.query(
      `UPDATE work_orders
       SET vendor_id = ?, is_external = 1, external_cost = ?, finance_status = 'pending', total_cost = labor_cost + parts_cost + ?
       WHERE id = ?`,
      [q.vendor_id, q.amount, q.amount, q.work_order_id]
    );
    await notifyRole('finance', {
      title: 'notif.financeApprovalNeeded', message: 'notif.financeApprovalNeededMsg', type: 'info',
      link: link(q.work_order_id), params: { wo_no: wo.wo_no, amount: Number(q.amount) },
    }, conn);
    return q;
  });

  res.locals.audit = {
    action: 'APPROVE', entity: 'vendor_quote', entityId: quoteId,
    newValues: { work_order_id: quote.work_order_id, vendor_id: quote.vendor_id, amount: quote.amount },
  };
  res.json({ message: 'ok' });
});

export const deleteQuote = asyncHandler(async (req, res) => {
  const quoteId = Number(req.params.quoteId);

  const quote = await withTransaction(async (conn) => {
    const [[q]] = await conn.query('SELECT * FROM vendor_quotes WHERE id = ? FOR UPDATE', [quoteId]);
    if (!q) throw httpError(404, 'errors.notFound');

    const [[wo]] = await conn.query('SELECT id, status FROM work_orders WHERE id = ? FOR UPDATE', [q.work_order_id]);
    if (!isOpen(wo.status)) throw httpError(409, 'errors.invalidState');

    await conn.query('DELETE FROM vendor_quotes WHERE id = ?', [quoteId]);
    if (q.is_approved) {
      await conn.query(
        `UPDATE work_orders
         SET vendor_id = NULL, is_external = 0, external_cost = 0, finance_status = 'not_required', total_cost = labor_cost + parts_cost
         WHERE id = ?`,
        [q.work_order_id]
      );
    }
    return q;
  });

  res.locals.audit = {
    action: 'DELETE', entity: 'vendor_quote', entityId: quoteId,
    oldValues: { work_order_id: quote.work_order_id, vendor_id: quote.vendor_id, amount: quote.amount },
  };
  res.json({ message: 'ok' });
});

export const financeDecision = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { decision, note } = req.body;

  if (decision === 'rejected' && !note) throw httpError(400, 'errors.reasonRequired');

  await withTransaction(async (conn) => {
    const [[wo]] = await conn.query('SELECT * FROM work_orders WHERE id = ? FOR UPDATE', [id]);
    if (!wo) throw httpError(404, 'errors.notFound');
    if (wo.finance_status !== 'pending') throw httpError(409, 'errors.invalidState');

    await conn.query('UPDATE work_orders SET finance_status = ? WHERE id = ?', [decision, id]);

    const payload = {
      title: decision === 'approved' ? 'notif.financeApproved' : 'notif.financeRejected',
      message: 'notif.financeDecisionMsg',
      type: decision === 'approved' ? 'success' : 'danger',
      link: link(id),
      params: { wo_no: wo.wo_no, note: note || '' },
    };
    if (wo.mechanic_id) await notifyUser(wo.mechanic_id, payload, conn);
    await notifyRole('fleet_manager', payload, conn);
  });

  res.locals.audit = {
    action: decision === 'approved' ? 'APPROVE' : 'REJECT', entity: 'work_order', entityId: id,
    oldValues: { finance_status: 'pending' }, newValues: { finance_status: decision, note: note || null },
  };
  res.json({ message: 'ok' });
});

export const completeWorkOrder = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;

  const done = await withTransaction(async (conn) => {
    const [[wo]] = await conn.query('SELECT * FROM work_orders WHERE id = ? FOR UPDATE', [id]);
    if (!wo) throw httpError(404, 'errors.notFound');
    if (!isOpen(wo.status)) throw httpError(409, 'errors.invalidState');
    if (wo.is_external && Number(wo.external_cost) > 0 && wo.finance_status !== 'approved') {
      throw httpError(409, 'errors.financeApprovalRequired');
    }

    const [[vehicle]] = await conn.query('SELECT * FROM vehicles WHERE id = ? FOR UPDATE', [wo.vehicle_id]);
    const odometer = Math.max(num(b.odometer, Number(wo.odometer ?? vehicle.current_odometer)), Number(vehicle.current_odometer));

    await conn.query('UPDATE work_orders SET labor_cost = ? WHERE id = ?', [num(b.labor_cost, Number(wo.labor_cost)), id]);
    await recomputeCosts(conn, id);
    await conn.query(
      "UPDATE work_orders SET status = 'completed', completed_at = NOW(), odometer = ?, mechanic_id = COALESCE(mechanic_id, ?) WHERE id = ?",
      [odometer, req.user.role === 'mechanic' ? req.user.id : null, id]
    );
    const [[fresh]] = await conn.query('SELECT total_cost FROM work_orders WHERE id = ?', [id]);
    const total = Number(fresh.total_cost);

    await conn.query('UPDATE vehicles SET current_odometer = GREATEST(current_odometer, ?) WHERE id = ?', [odometer, vehicle.id]);
    if (wo.schedule_id) {
      await conn.query(
        'UPDATE maintenance_schedules SET last_service_km = ?, last_service_date = CURDATE() WHERE id = ?',
        [odometer, wo.schedule_id]
      );
    }

    if (total > 0) {
      await conn.query(
        `INSERT INTO expenses (department_id, vehicle_id, category, amount, reference_type, reference_id, description, expense_date, created_by)
         VALUES (?, ?, 'maintenance', ?, 'work_order', ?, ?, ?, ?)`,
        [vehicle.department_id, vehicle.id, total, id, `${wo.wo_no}: ${wo.title}`, todayStr(), req.user.id]
      );
      await checkBudget(conn, vehicle.department_id);
    }

    await releaseVehicleIfClear(conn, vehicle.id);

    const payload = {
      title: 'notif.workOrderCompleted', message: 'notif.workOrderCompletedMsg', type: 'success', link: link(id),
      params: { wo_no: wo.wo_no, plate: vehicle.plate_number },
    };
    await notifyRole('fleet_manager', payload, conn);
    if (wo.reported_by && wo.reported_by !== req.user.id) await notifyUser(wo.reported_by, payload, conn);
    return { total, old: wo.status };
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'work_order', entityId: id,
    oldValues: { status: done.old }, newValues: { status: 'completed', total_cost: done.total },
  };
  res.json({ total_cost: done.total });
});

export const deleteWorkOrder = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  const wo = await withTransaction(async (conn) => {
    const [[row]] = await conn.query('SELECT * FROM work_orders WHERE id = ? FOR UPDATE', [id]);
    if (!row) throw httpError(404, 'errors.notFound');
    if (!['reported', 'cancelled'].includes(row.status)) throw httpError(409, 'errors.invalidState');

    const [parts] = await conn.query('SELECT id FROM work_order_parts WHERE work_order_id = ? LIMIT 1', [id]);
    if (parts.length) throw httpError(409, 'errors.invalidState');

    await conn.query('DELETE FROM work_orders WHERE id = ?', [id]);
    await releaseVehicleIfClear(conn, row.vehicle_id);
    return row;
  });

  removeFile(wo.photo);
  res.locals.audit = {
    action: 'DELETE', entity: 'work_order', entityId: id,
    oldValues: { wo_no: wo.wo_no, vehicle_id: wo.vehicle_id, title: wo.title, status: wo.status },
  };
  res.json({ message: 'ok' });
});

const SCHEDULE_SELECT = `
  SELECT ms.*, v.plate_number, v.make, v.model, v.current_odometer,
         DATEDIFF(DATE_ADD(ms.last_service_date, INTERVAL ms.interval_days DAY), CURDATE()) AS days_remaining
  FROM maintenance_schedules ms
  JOIN vehicles v ON v.id = ms.vehicle_id`;

const STATE_RANK = { overdue: 0, due_soon: 1, ok: 2 };

export const listSchedules = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, vehicle_id, state, is_active } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(ms.service_name LIKE ? OR v.plate_number LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (vehicle_id) { where.push('ms.vehicle_id = ?'); params.push(vehicle_id); }
  if (is_active !== undefined && is_active !== '') { where.push('ms.is_active = ?'); params.push(flag(is_active)); }

  const [rows] = await pool.query(`${SCHEDULE_SELECT} ${whereClause(where)}`, params);
  let list = rows.map((r) => ({ ...serviceState(r), is_active: !!r.is_active }));
  if (state) list = list.filter((s) => s.state === state);
  list.sort((a, b) => STATE_RANK[a.state] - STATE_RANK[b.state] || a.plate_number.localeCompare(b.plate_number));

  res.json(paged(list.slice(offset, offset + limit), list.length, { page, limit }));
});

export const createSchedule = asyncHandler(async (req, res) => {
  const b = req.body;
  if (!b.interval_km && !b.interval_days) throw httpError(422, 'errors.validation');

  const [r] = await pool.query(
    `INSERT INTO maintenance_schedules
       (vehicle_id, service_name, interval_km, interval_days, last_service_km, last_service_date, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      b.vehicle_id, b.service_name.trim(), b.interval_km || null, b.interval_days || null,
      num(b.last_service_km, 0), b.last_service_date || null, flag(b.is_active, 1),
    ]
  );
  res.locals.audit = {
    action: 'CREATE', entity: 'maintenance_schedule', entityId: r.insertId,
    newValues: { vehicle_id: Number(b.vehicle_id), service_name: b.service_name, interval_km: b.interval_km || null, interval_days: b.interval_days || null },
  };
  res.status(201).json({ id: r.insertId });
});

export const updateSchedule = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;
  const [rows] = await pool.query('SELECT * FROM maintenance_schedules WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  if (!b.interval_km && !b.interval_days) throw httpError(422, 'errors.validation');

  await pool.query(
    `UPDATE maintenance_schedules
     SET vehicle_id = ?, service_name = ?, interval_km = ?, interval_days = ?, last_service_km = ?, last_service_date = ?, is_active = ?
     WHERE id = ?`,
    [
      b.vehicle_id, b.service_name.trim(), b.interval_km || null, b.interval_days || null,
      num(b.last_service_km, Number(rows[0].last_service_km)), b.last_service_date || null, flag(b.is_active, rows[0].is_active), id,
    ]
  );
  res.locals.audit = {
    action: 'UPDATE', entity: 'maintenance_schedule', entityId: id,
    oldValues: { service_name: rows[0].service_name, interval_km: rows[0].interval_km, interval_days: rows[0].interval_days },
    newValues: { service_name: b.service_name, interval_km: b.interval_km || null, interval_days: b.interval_days || null },
  };
  res.json({ message: 'ok' });
});

export const deleteSchedule = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT service_name, vehicle_id FROM maintenance_schedules WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM maintenance_schedules WHERE id = ?', [id]);
  res.locals.audit = { action: 'DELETE', entity: 'maintenance_schedule', entityId: id, oldValues: rows[0] };
  res.json({ message: 'ok' });
});

export const maintenanceStats = asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT status, COUNT(*) AS count FROM work_orders GROUP BY status');
  const byStatus = { reported: 0, in_garage: 0, waiting_parts: 0, completed: 0, cancelled: 0 };
  rows.forEach((r) => { byStatus[r.status] = Number(r.count); });

  const [monthly] = await pool.query(
    `SELECT DATE_FORMAT(completed_at, '%Y-%m') AS month, SUM(total_cost) AS cost, COUNT(*) AS orders
     FROM work_orders
     WHERE status = 'completed' AND completed_at >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 11 MONTH)
     GROUP BY month ORDER BY month`
  );
  const [[pendingFinance]] = await pool.query("SELECT COUNT(*) AS n FROM work_orders WHERE finance_status = 'pending'");
  const [[warranty]] = await pool.query(
    `SELECT COUNT(*) AS n FROM vendor_quotes
     WHERE is_approved = 1 AND warranty_end BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)`
  );

  const [schedules] = await pool.query(`${SCHEDULE_SELECT} WHERE ms.is_active = 1`);
  const states = schedules.map(serviceState);

  res.json({
    byStatus,
    openOrders: byStatus.reported + byStatus.in_garage + byStatus.waiting_parts,
    monthly: monthly.map((m) => ({ month: m.month, cost: Number(m.cost), orders: Number(m.orders) })),
    pendingFinance: Number(pendingFinance.n),
    warrantiesExpiring: Number(warranty.n),
    serviceOverdue: states.filter((s) => s.state === 'overdue').length,
    serviceDueSoon: states.filter((s) => s.state === 'due_soon').length,
  });
});