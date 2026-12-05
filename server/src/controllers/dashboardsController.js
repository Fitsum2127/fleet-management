import pool from '../config/db.js';
import { asyncHandler } from '../utils/helpers.js';
import { todayStr } from '../utils/dates.js';
import { round2 } from '../utils/values.js';
import { driverOf } from '../utils/driverLookup.js';
import { serviceState } from '../services/maintenanceService.js';
import { computeScores } from '../services/scoreService.js';
import { parseJson } from '../services/geoMath.js';

function lastMonths(n) {
  const out = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

const fill = (months, rows, key = 'total') => {
  const map = new Map(rows.map((r) => [r.month, Number(r[key])]));
  return months.map((m) => ({ month: m, value: map.get(m) || 0 }));
};

const statusCounts = (rows, keys) => {
  const out = Object.fromEntries(keys.map((k) => [k, 0]));
  rows.forEach((r) => { out[r.status] = Number(r.n); });
  return out;
};

async function serviceAlerts() {
  const [rows] = await pool.query(
    `SELECT ms.*, v.plate_number, v.current_odometer,
            DATEDIFF(DATE_ADD(ms.last_service_date, INTERVAL ms.interval_days DAY), CURDATE()) AS days_remaining
     FROM maintenance_schedules ms JOIN vehicles v ON v.id = ms.vehicle_id WHERE ms.is_active = 1`
  );
  return rows
    .map(serviceState)
    .filter((s) => s.state !== 'ok')
    .sort((a, b) => (a.state === 'overdue' ? -1 : 1) - (b.state === 'overdue' ? -1 : 1));
}

export const adminDashboard = asyncHandler(async (req, res) => {
  const [[users]] = await pool.query('SELECT COUNT(*) AS total, COALESCE(SUM(is_active = 1), 0) AS active FROM users');
  const [[departments]] = await pool.query('SELECT COUNT(*) AS n FROM departments');
  const [[drivers]] = await pool.query('SELECT COUNT(*) AS n FROM drivers');
  const [[today]] = await pool.query('SELECT COUNT(*) AS n FROM audit_logs WHERE DATE(created_at) = CURDATE()');
  const [[alerts]] = await pool.query('SELECT COUNT(*) AS n FROM alerts WHERE is_resolved = 0');
  const [vehicleRows] = await pool.query('SELECT status, COUNT(*) AS n FROM vehicles GROUP BY status');
  const [byRole] = await pool.query(
    'SELECT r.code, COUNT(u.id) AS count FROM roles r LEFT JOIN users u ON u.role_id = r.id GROUP BY r.id, r.code ORDER BY r.id'
  );
  const [recent] = await pool.query(
    'SELECT id, user_name, action, entity, entity_id, created_at FROM audit_logs ORDER BY id DESC LIMIT 8'
  );

  const byStatus = statusCounts(vehicleRows, ['available', 'in_use', 'under_maintenance', 'out_of_service']);
  res.json({
    totalFleet: Object.values(byStatus).reduce((a, b) => a + b, 0),
    activeVehicles: byStatus.in_use,
    vehiclesByStatus: byStatus,
    totalUsers: Number(users.total),
    activeUsers: Number(users.active),
    departments: Number(departments.n),
    drivers: Number(drivers.n),
    actionsToday: Number(today.n),
    openAlerts: Number(alerts.n),
    usersByRole: byRole.map((r) => ({ code: r.code, count: Number(r.count) })),
    recentActivity: recent,
  });
});

export const fleetDashboard = asyncHandler(async (req, res) => {
  const months = lastMonths(12);
  const [vehicleRows] = await pool.query('SELECT status, COUNT(*) AS n FROM vehicles GROUP BY status');
  const byStatus = statusCounts(vehicleRows, ['available', 'in_use', 'under_maintenance', 'out_of_service']);

  const [pending] = await pool.query(
    `SELECT tr.id, tr.request_no, tr.destination, tr.trip_date, tr.passenger_count, tr.priority, u.full_name AS requester_name
     FROM trip_requests tr JOIN users u ON u.id = tr.requester_id
     WHERE tr.status = 'pending_fleet_manager'
     ORDER BY (tr.priority = 'emergency') DESC, tr.trip_date, tr.id LIMIT 8`
  );
  const [[pendingCount]] = await pool.query("SELECT COUNT(*) AS n FROM trip_requests WHERE status = 'pending_fleet_manager'");
  const [[emergency]] = await pool.query(
    "SELECT COUNT(*) AS n FROM trip_requests WHERE priority = 'emergency' AND status IN ('pending_dept_head', 'pending_fleet_manager')"
  );
  const [[active]] = await pool.query(
    `SELECT COUNT(*) AS n FROM trip_requests
     WHERE status IN ('assigned', 'in_progress') AND CURDATE() BETWEEN trip_date AND return_date`
  );
  const [alertRows] = await pool.query('SELECT alert_type, COUNT(*) AS n FROM alerts WHERE is_resolved = 0 GROUP BY alert_type');
  const [[flags]] = await pool.query("SELECT COUNT(*) AS n FROM fuel_flags WHERE status = 'open'");
  const [[docs]] = await pool.query(
    'SELECT COUNT(*) AS n FROM vehicle_documents WHERE expiry_date IS NOT NULL AND expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)'
  );
  const [recentAlerts] = await pool.query(
    `SELECT a.id, a.alert_type, a.severity, a.title, a.message, a.params, a.created_at, v.plate_number
     FROM alerts a LEFT JOIN vehicles v ON v.id = a.vehicle_id
     WHERE a.is_resolved = 0 ORDER BY a.id DESC LIMIT 6`
  );
  const [fuel] = await pool.query(
    `SELECT DATE_FORMAT(fuel_date, '%Y-%m') AS month, SUM(total_cost) AS total FROM fuel_logs
     WHERE fuel_date >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 11 MONTH) GROUP BY month`
  );
  const [maintenance] = await pool.query(
    `SELECT DATE_FORMAT(completed_at, '%Y-%m') AS month, SUM(total_cost) AS total FROM work_orders
     WHERE status = 'completed' AND completed_at >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 11 MONTH) GROUP BY month`
  );
  const services = await serviceAlerts();

  const fuelSeries = fill(months, fuel);
  const maintSeries = fill(months, maintenance);
  res.json({
    totalFleet: Object.values(byStatus).reduce((a, b) => a + b, 0),
    vehiclesByStatus: byStatus,
    pendingRequests: pending,
    pendingCount: Number(pendingCount.n),
    emergencyCount: Number(emergency.n),
    activeTripsToday: Number(active.n),
    alertsByType: Object.fromEntries(alertRows.map((r) => [r.alert_type, Number(r.n)])),
    openFuelFlags: Number(flags.n),
    documentsExpiring: Number(docs.n),
    serviceOverdue: services.filter((s) => s.state === 'overdue').length,
    serviceDueSoon: services.filter((s) => s.state === 'due_soon').length,
    recentAlerts: recentAlerts.map((a) => ({ ...a, params: parseJson(a.params, {}) })),
    monthly: months.map((m, i) => ({ month: m, fuel: fuelSeries[i].value, maintenance: maintSeries[i].value })),
  });
});

export const departmentDashboard = asyncHandler(async (req, res) => {
  const user = req.user;
  const year = new Date().getFullYear();
  const month = todayStr().slice(0, 7);

  const [headed] = await pool.query('SELECT id FROM departments WHERE head_user_id = ?', [user.id]);
  const headedIds = headed.map((d) => d.id);

  const [statusRows] = await pool.query(
    'SELECT status, COUNT(*) AS n FROM trip_requests WHERE requester_id = ? GROUP BY status',
    [user.id]
  );
  const byStatus = statusCounts(statusRows, [
    'pending_dept_head', 'pending_fleet_manager', 'assigned', 'in_progress', 'completed', 'rejected', 'cancelled',
  ]);

  let pendingApprovals = 0;
  if (headedIds.length) {
    const [[p]] = await pool.query(
      "SELECT COUNT(*) AS n FROM trip_requests WHERE status = 'pending_dept_head' AND department_id IN (?) AND requester_id <> ?",
      [headedIds, user.id]
    );
    pendingApprovals = Number(p.n);
  }

  const [recent] = await pool.query(
    `SELECT id, request_no, destination, trip_date, status, priority FROM trip_requests
     WHERE requester_id = ? ORDER BY id DESC LIMIT 5`,
    [user.id]
  );

  let budget = null;
  let quota = null;
  if (user.department_id) {
    const [[b]] = await pool.query(
      'SELECT amount FROM department_budgets WHERE department_id = ? AND fiscal_year = ?',
      [user.department_id, year]
    );
    const [[s]] = await pool.query(
      'SELECT COALESCE(SUM(amount), 0) AS spent FROM expenses WHERE department_id = ? AND YEAR(expense_date) = ?',
      [user.department_id, year]
    );
    if (b) {
      const amount = Number(b.amount);
      const spent = Number(s.spent);
      budget = {
        year, amount, spent, remaining: round2(amount - spent),
        percent_used: amount > 0 ? round2((spent / amount) * 100) : 0,
      };
    }
    const [[q]] = await pool.query(
      'SELECT quota_liters FROM fuel_quotas WHERE department_id = ? AND month = ?',
      [user.department_id, month]
    );
    const [[used]] = await pool.query(
      `SELECT COALESCE(SUM(liters), 0) AS used FROM fuel_vouchers
       WHERE department_id = ? AND DATE_FORMAT(created_at, '%Y-%m') = ? AND status IN ('issued', 'approved', 'redeemed')`,
      [user.department_id, month]
    );
    if (q) {
      quota = {
        month,
        quota_liters: Number(q.quota_liters),
        used_liters: Number(used.used),
        remaining_liters: Number(q.quota_liters) - Number(used.used),
      };
    }
  }

  res.json({
    requestsByStatus: byStatus,
    totalRequests: Object.values(byStatus).reduce((a, b) => a + b, 0),
    pendingApprovals,
    isHead: headedIds.length > 0,
    recentRequests: recent,
    budget,
    quota,
  });
});

export const driverDashboard = asyncHandler(async (req, res) => {
  const driver = await driverOf(req.user.id);

  const [[profile]] = await pool.query(
    `SELECT d.id, d.license_number, d.license_expiry, d.status, v.plate_number AS vehicle_plate, v.id AS vehicle_id,
            DATEDIFF(d.license_expiry, CURDATE()) AS license_days_left
     FROM drivers d LEFT JOIN vehicles v ON v.id = d.assigned_vehicle_id WHERE d.id = ?`,
    [driver.id]
  );
  const [trips] = await pool.query(
    `SELECT t.id, t.status, tr.request_no, tr.destination, tr.trip_date, tr.return_date, tr.departure_time, v.plate_number,
            (SELECT COUNT(*) FROM inspections i WHERE i.trip_id = t.id AND i.inspection_type = 'pre_trip') AS pre_trip_done
     FROM trips t
     JOIN trip_requests tr ON tr.id = t.request_id
     JOIN vehicles v ON v.id = t.vehicle_id
     WHERE t.driver_id = ? AND t.status IN ('scheduled', 'in_progress')
     ORDER BY FIELD(t.status, 'in_progress', 'scheduled'), tr.trip_date LIMIT 5`,
    [driver.id]
  );
  const [[monthStats]] = await pool.query(
    `SELECT COUNT(*) AS trips, COALESCE(SUM(distance), 0) AS km FROM trips
     WHERE driver_id = ? AND status = 'completed' AND DATE_FORMAT(end_time, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`,
    [driver.id]
  );
  const [[leaves]] = await pool.query(
    "SELECT COUNT(*) AS n FROM driver_leaves WHERE driver_id = ? AND status = 'pending'",
    [driver.id]
  );
  const [[fines]] = await pool.query(
    "SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS amount FROM traffic_fines WHERE driver_id = ? AND status = 'unpaid'",
    [driver.id]
  );
  const [[perDiem]] = await pool.query(
    "SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS amount FROM per_diems WHERE driver_id = ? AND status IN ('pending', 'approved')",
    [driver.id]
  );
  const [[vouchers]] = await pool.query(
    `SELECT COUNT(*) AS n FROM fuel_vouchers
     WHERE status = 'approved' AND expiry_date >= CURDATE() AND vehicle_id = ?`,
    [profile.vehicle_id || 0]
  );

  const scores = await computeScores();
  const mine = scores.find((s) => s.driver_id === driver.id);

  res.json({
    profile: { ...profile, license_days_left: Number(profile.license_days_left) },
    trips: trips.map((t) => ({ ...t, pre_trip_done: Number(t.pre_trip_done) > 0 })),
    thisMonth: { trips: Number(monthStats.trips), km: Number(monthStats.km) },
    pendingLeaves: Number(leaves.n),
    unpaidFines: { count: Number(fines.n), amount: Number(fines.amount) },
    perDiemOpen: { count: Number(perDiem.n), amount: Number(perDiem.amount) },
    approvedVouchers: Number(vouchers.n),
    score: mine ? { score: mine.score, rank: mine.rank, total_drivers: scores.length } : null,
  });
});

export const mechanicDashboard = asyncHandler(async (req, res) => {
  const [statusRows] = await pool.query('SELECT status, COUNT(*) AS n FROM work_orders GROUP BY status');
  const orders = statusCounts(statusRows, ['reported', 'in_garage', 'waiting_parts', 'completed', 'cancelled']);

  const [open] = await pool.query(
    `SELECT w.id, w.wo_no, w.title, w.status, w.priority, w.order_type, v.plate_number
     FROM work_orders w JOIN vehicles v ON v.id = w.vehicle_id
     WHERE w.status IN ('reported', 'in_garage', 'waiting_parts')
     ORDER BY FIELD(w.priority, 'urgent', 'high', 'normal', 'low'), w.id DESC LIMIT 8`
  );
  const [maintVehicles] = await pool.query(
    "SELECT id, plate_number, make, model FROM vehicles WHERE status = 'under_maintenance' ORDER BY plate_number LIMIT 8"
  );
  const [lowStock] = await pool.query(
    'SELECT id, part_no, name, quantity, min_level FROM spare_parts WHERE quantity <= min_level ORDER BY quantity LIMIT 6'
  );
  const [[lowCount]] = await pool.query('SELECT COUNT(*) AS n FROM spare_parts WHERE quantity <= min_level');
  const [[myRequests]] = await pool.query(
    "SELECT COUNT(*) AS n FROM parts_requests WHERE requested_by = ? AND status IN ('pending', 'approved')",
    [req.user.id]
  );
  const services = await serviceAlerts();

  res.json({
    orders,
    openOrders: orders.reported + orders.in_garage + orders.waiting_parts,
    openList: open,
    vehiclesUnderMaintenance: maintVehicles,
    lowStock,
    lowStockCount: Number(lowCount.n),
    myOpenPartRequests: Number(myRequests.n),
    serviceDue: services.slice(0, 6).map((s) => ({
      id: s.id, plate_number: s.plate_number, service_name: s.service_name, state: s.state,
      km_remaining: s.km_remaining, days_remaining: s.days_remaining,
    })),
    serviceOverdue: services.filter((s) => s.state === 'overdue').length,
  });
});

export const financeDashboard = asyncHandler(async (req, res) => {
  const year = new Date().getFullYear();
  const month = todayStr().slice(0, 7);
  const months = lastMonths(12);

  const [[vouchers]] = await pool.query(
    "SELECT COUNT(*) AS n, COALESCE(SUM(estimated_cost), 0) AS amount FROM fuel_vouchers WHERE status = 'issued'"
  );
  const [[workOrders]] = await pool.query(
    "SELECT COUNT(*) AS n, COALESCE(SUM(external_cost), 0) AS amount FROM work_orders WHERE finance_status = 'pending'"
  );
  const [[purchases]] = await pool.query(
    "SELECT COUNT(*) AS n, COALESCE(SUM(estimated_cost), 0) AS amount FROM purchase_requests WHERE status = 'pending'"
  );
  const [[perDiems]] = await pool.query(
    "SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS amount FROM per_diems WHERE status = 'pending'"
  );
  const [byCategory] = await pool.query(
    `SELECT category, SUM(amount) AS total FROM expenses
     WHERE DATE_FORMAT(expense_date, '%Y-%m') = ? GROUP BY category ORDER BY total DESC`,
    [month]
  );
  const [trend] = await pool.query(
    `SELECT DATE_FORMAT(expense_date, '%Y-%m') AS month, SUM(amount) AS total FROM expenses
     WHERE expense_date >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 11 MONTH) GROUP BY month`
  );
  const [budgets] = await pool.query(
    `SELECT b.department_id, d.name, d.name_am, b.amount,
            COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.department_id = b.department_id AND YEAR(e.expense_date) = b.fiscal_year), 0) AS spent
     FROM department_budgets b JOIN departments d ON d.id = b.department_id WHERE b.fiscal_year = ?`,
    [year]
  );

  const atRisk = budgets
    .map((b) => ({
      department_id: b.department_id, name: b.name, name_am: b.name_am,
      amount: Number(b.amount), spent: Number(b.spent),
      percent_used: Number(b.amount) > 0 ? round2((Number(b.spent) / Number(b.amount)) * 100) : 0,
    }))
    .filter((b) => b.percent_used >= 80)
    .sort((a, b) => b.percent_used - a.percent_used);

  const series = fill(months, trend);
  res.json({
    pending: {
      vouchers: { count: Number(vouchers.n), amount: Number(vouchers.amount) },
      workOrders: { count: Number(workOrders.n), amount: Number(workOrders.amount) },
      purchases: { count: Number(purchases.n), amount: Number(purchases.amount) },
      perDiems: { count: Number(perDiems.n), amount: Number(perDiems.amount) },
    },
    pendingTotal: Number(vouchers.n) + Number(workOrders.n) + Number(purchases.n) + Number(perDiems.n),
    monthByCategory: byCategory.map((r) => ({ category: r.category, total: Number(r.total) })),
    monthTotal: round2(byCategory.reduce((s, r) => s + Number(r.total), 0)),
    trend: months.map((m, i) => ({ month: m, total: series[i].value })),
    budgetsAtRisk: atRisk,
  });
});

export const storeDashboard = asyncHandler(async (req, res) => {
  const [[parts]] = await pool.query(
    `SELECT COUNT(*) AS total, COALESCE(SUM(quantity * unit_cost), 0) AS value,
            COALESCE(SUM(quantity <= min_level), 0) AS low, COALESCE(SUM(quantity = 0), 0) AS out_of_stock
     FROM spare_parts`
  );
  const [lowStock] = await pool.query(
    'SELECT id, part_no, name, quantity, min_level, unit FROM spare_parts WHERE quantity <= min_level ORDER BY quantity LIMIT 8'
  );
  const [requestRows] = await pool.query('SELECT status, COUNT(*) AS n FROM parts_requests GROUP BY status');
  const [[purchases]] = await pool.query("SELECT COUNT(*) AS n FROM purchase_requests WHERE status IN ('pending', 'approved')");
  const [movements] = await pool.query(
    `SELECT sm.id, sm.movement_type, sm.quantity, sm.created_at, p.name AS part_name, p.unit
     FROM stock_movements sm JOIN spare_parts p ON p.id = sm.part_id ORDER BY sm.id DESC LIMIT 8`
  );
  const [[tires]] = await pool.query("SELECT COUNT(*) AS n FROM tires WHERE status = 'in_stock'");
  const [[batteries]] = await pool.query("SELECT COUNT(*) AS n FROM batteries WHERE status = 'in_stock'");

  const requestCounts = statusCounts(requestRows, ['pending', 'approved', 'issued', 'rejected']);
  res.json({
    totalParts: Number(parts.total),
    stockValue: Number(parts.value),
    lowStockCount: Number(parts.low),
    outOfStock: Number(parts.out_of_stock),
    lowStock,
    requests: requestCounts,
    openPurchases: Number(purchases.n),
    recentMovements: movements,
    tiresInStock: Number(tires.n),
    batteriesInStock: Number(batteries.n),
  });
});