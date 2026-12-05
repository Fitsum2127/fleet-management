import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { todayStr } from '../utils/dates.js';
import { num, round2 } from '../utils/values.js';
import { computeDepreciation } from '../utils/depreciation.js';
import { checkBudget } from '../services/budgetService.js';

const decorateBudget = (b) => {
  const amount = Number(b.amount);
  const spent = Number(b.spent);
  const percent = amount > 0 ? round2((spent / amount) * 100) : 0;
  return {
    ...b,
    amount,
    spent,
    remaining: round2(amount - spent),
    percent_used: percent,
    level: percent >= 100 ? 'exceeded' : percent >= 80 ? 'warning' : 'ok',
  };
};

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function period(req) {
  const to = req.query.from || req.query.to ? req.query.to || todayStr() : todayStr();
  const start = new Date();
  start.setFullYear(start.getFullYear() - 1);
  const from = req.query.from || iso(start);
  return { from, to };
}

export const listBudgets = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req, { defaultLimit: 20 });
  const { fiscal_year, department_id } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'department_head') {
    if (!req.user.department_id) return res.json(paged([], 0, { page, limit }));
    where.push('b.department_id = ?');
    params.push(req.user.department_id);
  } else if (department_id) {
    where.push('b.department_id = ?');
    params.push(department_id);
  }
  if (fiscal_year) { where.push('b.fiscal_year = ?'); params.push(fiscal_year); }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM department_budgets b ${w}`, params);
  const [rows] = await pool.query(
    `SELECT b.id, b.department_id, b.fiscal_year, b.amount, d.name AS department_name, d.name_am AS department_name_am,
            COALESCE((SELECT SUM(e.amount) FROM expenses e
                      WHERE e.department_id = b.department_id AND YEAR(e.expense_date) = b.fiscal_year), 0) AS spent
     FROM department_budgets b JOIN departments d ON d.id = b.department_id
     ${w} ORDER BY b.fiscal_year DESC, d.name LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows.map(decorateBudget), Number(total), { page, limit }));
});

export const budgetSummary = asyncHandler(async (req, res) => {
  const departmentId = Number(req.params.departmentId);
  const year = Number(req.query.year) || new Date().getFullYear();

  if (req.user.role === 'department_head' && req.user.department_id !== departmentId) throw httpError(403, 'errors.forbidden');

  const [[dept]] = await pool.query('SELECT id, name, name_am FROM departments WHERE id = ?', [departmentId]);
  if (!dept) throw httpError(404, 'errors.notFound');

  const [[budget]] = await pool.query('SELECT amount FROM department_budgets WHERE department_id = ? AND fiscal_year = ?', [departmentId, year]);
  const [byCategory] = await pool.query(
    `SELECT category, SUM(amount) AS total FROM expenses
     WHERE department_id = ? AND YEAR(expense_date) = ? GROUP BY category ORDER BY total DESC`,
    [departmentId, year]
  );
  const [monthly] = await pool.query(
    `SELECT DATE_FORMAT(expense_date, '%Y-%m') AS month, SUM(amount) AS total FROM expenses
     WHERE department_id = ? AND YEAR(expense_date) = ? GROUP BY month ORDER BY month`,
    [departmentId, year]
  );

  const spent = byCategory.reduce((s, r) => s + Number(r.total), 0);
  const view = decorateBudget({ amount: budget ? budget.amount : 0, spent });
  res.json({
    department: dept,
    year,
    has_budget: !!budget,
    ...view,
    byCategory: byCategory.map((r) => ({ category: r.category, total: Number(r.total) })),
    monthly: monthly.map((r) => ({ month: r.month, total: Number(r.total) })),
  });
});

export const saveBudget = asyncHandler(async (req, res) => {
  const { department_id, fiscal_year, amount } = req.body;

  const [old] = await pool.query('SELECT amount FROM department_budgets WHERE department_id = ? AND fiscal_year = ?', [department_id, fiscal_year]);
  await pool.query(
    `INSERT INTO department_budgets (department_id, fiscal_year, amount) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE amount = VALUES(amount)`,
    [department_id, fiscal_year, amount]
  );
  const [[row]] = await pool.query('SELECT id FROM department_budgets WHERE department_id = ? AND fiscal_year = ?', [department_id, fiscal_year]);
  await checkBudget(pool, Number(department_id));

  res.locals.audit = {
    action: old.length ? 'UPDATE' : 'CREATE', entity: 'department_budget', entityId: row.id,
    oldValues: old.length ? { amount: old[0].amount } : undefined,
    newValues: { department_id: Number(department_id), fiscal_year: Number(fiscal_year), amount: Number(amount) },
  };
  res.status(201).json({ id: row.id });
});

export const deleteBudget = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM department_budgets WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM department_budgets WHERE id = ?', [id]);
  res.locals.audit = {
    action: 'DELETE', entity: 'department_budget', entityId: id,
    oldValues: { department_id: rows[0].department_id, fiscal_year: rows[0].fiscal_year, amount: rows[0].amount },
  };
  res.json({ message: 'ok' });
});

export const costPerKm = asyncHandler(async (req, res) => {
  const { from, to } = period(req);
  const f = `${from} 00:00:00`;
  const t = `${to} 23:59:59`;

  const [vehicles] = await pool.query('SELECT * FROM vehicles ORDER BY plate_number');
  const [fuel] = await pool.query(
    `SELECT vehicle_id, SUM(total_cost) AS cost, COALESCE(SUM(km_since_last), 0) AS km
     FROM fuel_logs WHERE fuel_date BETWEEN ? AND ? GROUP BY vehicle_id`,
    [f, t]
  );
  const [maint] = await pool.query(
    `SELECT vehicle_id, SUM(total_cost) AS cost FROM work_orders
     WHERE status = 'completed' AND completed_at BETWEEN ? AND ? GROUP BY vehicle_id`,
    [f, t]
  );
  const [insurance] = await pool.query(
    `SELECT vehicle_id, SUM(amount) AS cost FROM expenses
     WHERE category = 'insurance' AND vehicle_id IS NOT NULL AND expense_date BETWEEN ? AND ? GROUP BY vehicle_id`,
    [from, to]
  );
  const [drivers] = await pool.query(
    `SELECT t.vehicle_id, SUM(pd.amount) AS cost FROM per_diems pd JOIN trips t ON t.id = pd.trip_id
     WHERE pd.status IN ('approved', 'paid') AND pd.created_at BETWEEN ? AND ? GROUP BY t.vehicle_id`,
    [f, t]
  );
  const [trips] = await pool.query(
    `SELECT vehicle_id, SUM(distance) AS km FROM trips
     WHERE status = 'completed' AND end_time BETWEEN ? AND ? GROUP BY vehicle_id`,
    [f, t]
  );

  const map = (rows, key = 'cost') => new Map(rows.map((r) => [r.vehicle_id, Number(r[key])]));
  const fuelCost = map(fuel);
  const fuelKm = map(fuel, 'km');
  const maintCost = map(maint);
  const insCost = map(insurance);
  const driverCost = map(drivers);
  const tripKm = map(trips, 'km');

  const years = Math.max((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / (365.25 * 86400000), 0);

  const list = vehicles.map((v) => {
    const dep = computeDepreciation(v);
    const purchased = v.purchase_date && v.purchase_date <= to;
    const depreciation = purchased ? round2(dep.annual_depreciation * years) : 0;
    const fuelC = fuelCost.get(v.id) || 0;
    const maintC = maintCost.get(v.id) || 0;
    const insC = insCost.get(v.id) || 0;
    const drvC = driverCost.get(v.id) || 0;
    const total = round2(fuelC + maintC + insC + drvC + depreciation);
    const distance = Math.max(tripKm.get(v.id) || 0, fuelKm.get(v.id) || 0);

    return {
      vehicle_id: v.id, plate_number: v.plate_number, make: v.make, model: v.model,
      fuel_cost: fuelC, maintenance_cost: maintC, insurance_cost: insC, driver_cost: drvC, depreciation,
      total_cost: total, distance, cost_per_km: distance > 0 ? round2(total / distance) : null,
    };
  });

  list.sort((a, b) => {
    if (a.cost_per_km === null && b.cost_per_km === null) return a.plate_number.localeCompare(b.plate_number);
    if (a.cost_per_km === null) return 1;
    if (b.cost_per_km === null) return -1;
    return a.cost_per_km - b.cost_per_km;
  });
  let rank = 0;
  list.forEach((r) => { r.rank = r.cost_per_km === null ? null : (rank += 1); });

  const totalCost = round2(list.reduce((s, r) => s + r.total_cost, 0));
  const totalKm = list.reduce((s, r) => s + r.distance, 0);
  res.json({
    from, to, data: list,
    summary: { total_cost: totalCost, total_distance: totalKm, avg_cost_per_km: totalKm > 0 ? round2(totalCost / totalKm) : null },
  });
});

const EXPENSE_BASE = `
  SELECT e.*, v.plate_number, d.name AS department_name, d.name_am AS department_name_am, u.full_name AS created_by_name
  FROM expenses e
  LEFT JOIN vehicles v ON v.id = e.vehicle_id
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN users u ON u.id = e.created_by`;

function expenseFilters(req) {
  const { q, category, department_id, vehicle_id, from, to } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'department_head') {
    where.push('e.department_id = ?');
    params.push(req.user.department_id || 0);
  } else if (department_id) {
    where.push('e.department_id = ?');
    params.push(department_id);
  }
  if (q) { where.push('(e.description LIKE ? OR v.plate_number LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  if (category) { where.push('e.category = ?'); params.push(category); }
  if (vehicle_id) { where.push('e.vehicle_id = ?'); params.push(vehicle_id); }
  if (from) { where.push('e.expense_date >= ?'); params.push(from); }
  if (to) { where.push('e.expense_date <= ?'); params.push(to); }
  return { where, params };
}

export const listExpenses = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { where, params } = expenseFilters(req);
  const w = whereClause(where);

  const [[{ total, sum }]] = await pool.query(
    `SELECT COUNT(*) AS total, COALESCE(SUM(e.amount), 0) AS sum FROM expenses e LEFT JOIN vehicles v ON v.id = e.vehicle_id ${w}`,
    params
  );
  const [rows] = await pool.query(`${EXPENSE_BASE} ${w} ORDER BY e.expense_date DESC, e.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json({ ...paged(rows.map((r) => ({ ...r, amount: Number(r.amount) })), Number(total), { page, limit }), total_amount: Number(sum) });
});

export const expenseSummary = asyncHandler(async (req, res) => {
  const { where, params } = expenseFilters(req);
  const hasFrom = !!req.query.from;
  if (!hasFrom) {
    where.push("e.expense_date >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 11 MONTH)");
  }
  const w = whereClause(where);
  const join = 'FROM expenses e LEFT JOIN vehicles v ON v.id = e.vehicle_id LEFT JOIN departments d ON d.id = e.department_id';

  const [byCategory] = await pool.query(`SELECT e.category, SUM(e.amount) AS total ${join} ${w} GROUP BY e.category ORDER BY total DESC`, params);
  const [byMonth] = await pool.query(
    `SELECT DATE_FORMAT(e.expense_date, '%Y-%m') AS month, SUM(e.amount) AS total ${join} ${w} GROUP BY month ORDER BY month`,
    params
  );
  const [byDepartment] = await pool.query(
    `SELECT d.id, d.name, d.name_am, SUM(e.amount) AS total ${join} ${w} GROUP BY d.id, d.name, d.name_am ORDER BY total DESC LIMIT 10`,
    params
  );
  res.json({
    byCategory: byCategory.map((r) => ({ category: r.category, total: Number(r.total) })),
    byMonth: byMonth.map((r) => ({ month: r.month, total: Number(r.total) })),
    byDepartment: byDepartment.filter((r) => r.id).map((r) => ({ id: r.id, name: r.name, name_am: r.name_am, total: Number(r.total) })),
  });
});

export const createExpense = asyncHandler(async (req, res) => {
  const b = req.body;
  const [r] = await pool.query(
    `INSERT INTO expenses (department_id, vehicle_id, category, amount, description, expense_date, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [b.department_id || null, b.vehicle_id || null, b.category, b.amount, b.description || null, b.expense_date || todayStr(), req.user.id]
  );
  if (b.department_id) await checkBudget(pool, Number(b.department_id));

  res.locals.audit = {
    action: 'CREATE', entity: 'expense', entityId: r.insertId,
    newValues: { category: b.category, amount: Number(b.amount), department_id: b.department_id || null, vehicle_id: b.vehicle_id || null },
  };
  res.status(201).json({ id: r.insertId });
});

export const deleteExpense = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM expenses WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  if (rows[0].reference_type) throw httpError(409, 'errors.invalidState');

  await pool.query('DELETE FROM expenses WHERE id = ?', [id]);
  res.locals.audit = {
    action: 'DELETE', entity: 'expense', entityId: id,
    oldValues: { category: rows[0].category, amount: rows[0].amount, department_id: rows[0].department_id },
  };
  res.json({ message: 'ok' });
});