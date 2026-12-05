import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { withTransaction } from '../utils/db.js';
import { num } from '../utils/values.js';
import { adjustStock, consumePartForWorkOrder } from '../services/stockService.js';

const decorate = (p) => ({ ...p, is_low: Number(p.quantity) <= Number(p.min_level) });

export const listParts = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, category, low, out } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(p.part_no LIKE ? OR p.name LIKE ? OR p.category LIKE ? OR p.location LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (category) { where.push('p.category = ?'); params.push(category); }
  if (low === '1') where.push('p.quantity <= p.min_level');
  if (out === '1') where.push('p.quantity = 0');

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM spare_parts p ${w}`, params);
  const [rows] = await pool.query(
    `SELECT p.* FROM spare_parts p ${w} ORDER BY (p.quantity <= p.min_level) DESC, p.name LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows.map(decorate), Number(total), { page, limit }));
});

export const partStats = asyncHandler(async (req, res) => {
  const [[s]] = await pool.query(
    `SELECT COUNT(*) AS total, COALESCE(SUM(quantity * unit_cost), 0) AS value,
            COALESCE(SUM(quantity <= min_level), 0) AS low, COALESCE(SUM(quantity = 0), 0) AS out_of_stock
     FROM spare_parts`
  );
  const [[pending]] = await pool.query("SELECT COUNT(*) AS n FROM parts_requests WHERE status = 'pending'");
  const [[purchases]] = await pool.query("SELECT COUNT(*) AS n FROM purchase_requests WHERE status IN ('pending', 'approved')");
  res.json({
    total: Number(s.total),
    stockValue: Number(s.value),
    lowStock: Number(s.low),
    outOfStock: Number(s.out_of_stock),
    pendingRequests: Number(pending.n),
    openPurchases: Number(purchases.n),
  });
});

export const listCategories = asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT DISTINCT category FROM spare_parts WHERE category IS NOT NULL ORDER BY category');
  res.json({ data: rows.map((r) => r.category) });
});

export const getPart = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM spare_parts WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  const [movements] = await pool.query(
    `SELECT sm.*, u.full_name AS user_name
     FROM stock_movements sm LEFT JOIN users u ON u.id = sm.created_by
     WHERE sm.part_id = ? ORDER BY sm.id DESC LIMIT 20`,
    [id]
  );
  const [[usage]] = await pool.query(
    'SELECT COALESCE(SUM(quantity), 0) AS used FROM work_order_parts WHERE part_id = ?',
    [id]
  );
  res.json({ part: decorate(rows[0]), movements, total_used: Number(usage.used) });
});

export const createPart = asyncHandler(async (req, res) => {
  const b = req.body;
  const qty = num(b.quantity, 0);
  const cost = num(b.unit_cost, 0);

  const id = await withTransaction(async (conn) => {
    const [ins] = await conn.query(
      `INSERT INTO spare_parts (part_no, name, category, unit, quantity, min_level, unit_cost, location)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?)`,
      [b.part_no.trim(), b.name.trim(), b.category || null, b.unit || 'pcs', num(b.min_level, 5), cost, b.location || null]
    );
    if (qty > 0) {
      await adjustStock(conn, {
        partId: ins.insertId, delta: qty, unitCost: cost, refType: 'opening', note: 'Opening stock', userId: req.user.id,
      });
    }
    return ins.insertId;
  });

  res.locals.audit = {
    action: 'CREATE', entity: 'spare_part', entityId: id,
    newValues: { part_no: b.part_no, name: b.name, quantity: qty, min_level: num(b.min_level, 5), unit_cost: cost },
  };
  res.status(201).json({ id });
});

export const updatePart = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;
  const [rows] = await pool.query('SELECT * FROM spare_parts WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  const old = rows[0];

  await pool.query(
    `UPDATE spare_parts
     SET part_no = ?, name = ?, category = ?, unit = ?, min_level = ?, unit_cost = ?, location = ? WHERE id = ?`,
    [
      b.part_no.trim(), b.name.trim(), b.category || null, b.unit || 'pcs',
      num(b.min_level, Number(old.min_level)), num(b.unit_cost, Number(old.unit_cost)), b.location || null, id,
    ]
  );
  res.locals.audit = {
    action: 'UPDATE', entity: 'spare_part', entityId: id,
    oldValues: { part_no: old.part_no, name: old.name, min_level: old.min_level, unit_cost: old.unit_cost },
    newValues: { part_no: b.part_no, name: b.name, min_level: num(b.min_level, Number(old.min_level)), unit_cost: num(b.unit_cost, Number(old.unit_cost)) },
  };
  res.json({ message: 'ok' });
});

export const deletePart = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM spare_parts WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await withTransaction(async (conn) => {
    await conn.query('DELETE FROM stock_movements WHERE part_id = ?', [id]);
    await conn.query('DELETE FROM spare_parts WHERE id = ?', [id]);
    await conn.query('DELETE FROM alerts WHERE ref_key = ?', [`low-stock-${id}`]);
  });

  res.locals.audit = {
    action: 'DELETE', entity: 'spare_part', entityId: id,
    oldValues: { part_no: rows[0].part_no, name: rows[0].name, quantity: rows[0].quantity },
  };
  res.json({ message: 'ok' });
});

export const stockIn = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const qty = Number(req.body.quantity);
  const cost = req.body.unit_cost === undefined || req.body.unit_cost === '' ? null : Number(req.body.unit_cost);

  const out = await withTransaction((conn) =>
    adjustStock(conn, { partId: id, delta: qty, unitCost: cost, refType: 'manual', note: req.body.note || null, userId: req.user.id })
  );

  res.locals.audit = {
    action: 'UPDATE', entity: 'spare_part', entityId: id,
    oldValues: { quantity: out.part.quantity }, newValues: { quantity: out.quantity, stock_in: qty },
  };
  res.json({ quantity: out.quantity });
});

export const stockOut = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const qty = Number(req.body.quantity);
  const workOrderId = req.body.work_order_id ? Number(req.body.work_order_id) : null;

  const out = await withTransaction(async (conn) => {
    if (workOrderId) {
      const r = await consumePartForWorkOrder(conn, { workOrderId, partId: id, quantity: qty, userId: req.user.id, note: req.body.note || null });
      return { quantity: r.quantity_left, before: r.quantity_left + qty };
    }
    const r = await adjustStock(conn, { partId: id, delta: -qty, refType: 'manual', note: req.body.note || null, userId: req.user.id });
    return { quantity: r.quantity, before: Number(r.part.quantity) };
  });

  res.locals.audit = {
    action: 'UPDATE', entity: 'spare_part', entityId: id,
    oldValues: { quantity: out.before }, newValues: { quantity: out.quantity, stock_out: qty, work_order_id: workOrderId },
  };
  res.json({ quantity: out.quantity });
});

export const listMovements = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, part_id, movement_type, from, to } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(p.part_no LIKE ? OR p.name LIKE ? OR sm.note LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (part_id) { where.push('sm.part_id = ?'); params.push(part_id); }
  if (movement_type) { where.push('sm.movement_type = ?'); params.push(movement_type); }
  if (from) { where.push('sm.created_at >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('sm.created_at <= ?'); params.push(`${to} 23:59:59`); }

  const w = whereClause(where);
  const join = 'FROM stock_movements sm JOIN spare_parts p ON p.id = sm.part_id LEFT JOIN users u ON u.id = sm.created_by';

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${join} ${w}`, params);
  const [rows] = await pool.query(
    `SELECT sm.*, p.part_no, p.name AS part_name, p.unit, u.full_name AS user_name
     ${join} ${w} ORDER BY sm.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows, Number(total), { page, limit }));
});