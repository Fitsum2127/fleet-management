import { notifyUser } from '../utils/notify.js';

const OPEN_STATUSES = ['reported', 'in_garage', 'waiting_parts'];

export const isOpen = (status) => OPEN_STATUSES.includes(status);

export async function releaseAssignments(conn, vehicleId, plate, comment = 'timeline.vehicleMaintenance') {
  const [pending] = await conn.query(
    `SELECT tr.id, tr.request_no, tr.requester_id, dr.user_id AS driver_user_id
     FROM trip_requests tr LEFT JOIN drivers dr ON dr.id = tr.driver_id
     WHERE tr.vehicle_id = ? AND tr.status = 'assigned' FOR UPDATE`,
    [vehicleId]
  );

  for (const p of pending) {
    await conn.query(
      "UPDATE trip_requests SET status = 'pending_fleet_manager', vehicle_id = NULL, driver_id = NULL WHERE id = ?",
      [p.id]
    );
    await conn.query("DELETE FROM trips WHERE request_id = ? AND status = 'scheduled'", [p.id]);
    await conn.query(
      `INSERT INTO trip_approvals (request_id, stage, decision, approver_id, comment)
       VALUES (?, 'fleet_manager', 'rejected', NULL, ?)`,
      [p.id, comment]
    );
    const params = { request_no: p.request_no, plate };
    await notifyUser(p.requester_id, {
      title: 'notif.assignmentBlocked', message: 'notif.assignmentBlockedMsg', type: 'warning',
      link: `/trip-requests/${p.id}`, params,
    }, conn);
    if (p.driver_user_id) {
      await notifyUser(p.driver_user_id, {
        title: 'notif.assignmentBlocked', message: 'notif.assignmentBlockedMsg', type: 'warning',
        link: '/trips', params,
      }, conn);
    }
  }
  return pending.length;
}

export async function releaseVehicleIfClear(conn, vehicleId) {
  const [open] = await conn.query(
    "SELECT id FROM work_orders WHERE vehicle_id = ? AND status IN ('reported', 'in_garage', 'waiting_parts') LIMIT 1",
    [vehicleId]
  );
  if (!open.length) {
    await conn.query("UPDATE vehicles SET status = 'available' WHERE id = ? AND status = 'under_maintenance'", [vehicleId]);
  }
}

export async function recomputeCosts(conn, workOrderId) {
  const [[parts]] = await conn.query(
    'SELECT COALESCE(SUM(quantity * unit_cost), 0) AS total FROM work_order_parts WHERE work_order_id = ?',
    [workOrderId]
  );
  await conn.query(
    'UPDATE work_orders SET parts_cost = ?, total_cost = labor_cost + ? + external_cost WHERE id = ?',
    [parts.total, parts.total, workOrderId]
  );
}

export function serviceState(schedule) {
  const kmRemaining = schedule.interval_km
    ? Number(schedule.last_service_km) + Number(schedule.interval_km) - Number(schedule.current_odometer)
    : null;
  const daysRemaining =
    schedule.days_remaining === null || schedule.days_remaining === undefined ? null : Number(schedule.days_remaining);

  let state = 'ok';
  if ((kmRemaining !== null && kmRemaining < 0) || (daysRemaining !== null && daysRemaining < 0)) {
    state = 'overdue';
  } else if ((kmRemaining !== null && kmRemaining <= 500) || (daysRemaining !== null && daysRemaining <= 14)) {
    state = 'due_soon';
  }
  return { ...schedule, km_remaining: kmRemaining, days_remaining: daysRemaining, state };
}