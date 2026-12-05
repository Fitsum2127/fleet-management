import { httpError } from '../utils/helpers.js';
import { notifyRole } from '../utils/notify.js';
import { recomputeCosts, isOpen } from './maintenanceService.js';

export async function adjustStock(conn, { partId, delta, unitCost = null, refType = null, refId = null, note = null, userId = null }) {
  const [[part]] = await conn.query('SELECT * FROM spare_parts WHERE id = ? FOR UPDATE', [partId]);
  if (!part) throw httpError(404, 'errors.notFound');
  if (!delta) throw httpError(422, 'errors.validation');

  const oldQty = Number(part.quantity);
  const newQty = oldQty + delta;
  if (newQty < 0) throw httpError(409, 'errors.insufficientStock');

  const newCost = delta > 0 && unitCost !== null ? Number(unitCost) : Number(part.unit_cost);

  await conn.query('UPDATE spare_parts SET quantity = ?, unit_cost = ? WHERE id = ?', [newQty, newCost, partId]);
  await conn.query(
    `INSERT INTO stock_movements (part_id, movement_type, quantity, unit_cost, reference_type, reference_id, note, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [partId, delta > 0 ? 'in' : 'out', Math.abs(delta), newCost, refType, refId, note, userId]
  );

  const refKey = `low-stock-${partId}`;
  if (newQty <= Number(part.min_level)) {
    const params = { part: part.name, quantity: newQty, min: part.min_level };
    await conn.query(
      `INSERT INTO alerts (alert_type, severity, title, message, params, ref_key)
       VALUES ('low_stock', 'warning', 'notif.lowStock', 'notif.lowStockMsg', ?, ?)
       ON DUPLICATE KEY UPDATE is_resolved = 0, params = VALUES(params)`,
      [JSON.stringify(params), refKey]
    );
    if (oldQty > Number(part.min_level)) {
      await notifyRole('storekeeper', {
        title: 'notif.lowStock', message: 'notif.lowStockMsg', type: 'warning', link: `/inventory/${partId}`, params,
      }, conn);
    }
  } else {
    await conn.query('UPDATE alerts SET is_resolved = 1 WHERE ref_key = ?', [refKey]);
  }

  return { part, quantity: newQty, unit_cost: newCost };
}

export async function consumePartForWorkOrder(conn, { workOrderId, partId, quantity, userId, note = null }) {
  const [[wo]] = await conn.query('SELECT id, status, wo_no FROM work_orders WHERE id = ? FOR UPDATE', [workOrderId]);
  if (!wo) throw httpError(404, 'errors.notFound');
  if (!isOpen(wo.status)) throw httpError(409, 'errors.invalidState');

  const stock = await adjustStock(conn, {
    partId, delta: -quantity, refType: 'work_order', refId: workOrderId, note: note || wo.wo_no, userId,
  });
  const [r] = await conn.query(
    'INSERT INTO work_order_parts (work_order_id, part_id, quantity, unit_cost) VALUES (?, ?, ?, ?)',
    [workOrderId, partId, quantity, stock.unit_cost]
  );
  await recomputeCosts(conn, workOrderId);
  return { id: r.insertId, part_name: stock.part.name, quantity_left: stock.quantity };
}