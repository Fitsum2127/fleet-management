import pool from '../config/db.js';
import { todayStr } from '../utils/dates.js';
import { round2 } from '../utils/values.js';
import { computeCostPerKm } from './costService.js';

const A = 'system_admin';
const F = 'fleet_manager';
const N = 'finance';
const M = 'mechanic';
const S = 'storekeeper';

const sum = (rows, key) => rows.reduce((s, r) => s + Number(r[key] || 0), 0);
const range = (from, to) => [`${from} 00:00:00`, `${to} 23:59:59`];

export const REPORTS = {
  fuel: {
    title: 'Fuel Report', roles: [A, F, N], dateFilter: true,
    async build({ from, to }) {
      const [f, t] = range(from, to);
      const [rows] = await pool.query(
        `SELECT DATE_FORMAT(l.fuel_date, '%Y-%m-%d %H:%i') AS fuel_date, v.plate_number, u.full_name AS driver_name,
                l.station, l.liters, l.price_per_liter, l.total_cost, l.odometer, l.km_per_liter,
                IF(l.flagged, 'Yes', 'No') AS flagged
         FROM fuel_logs l
         JOIN vehicles v ON v.id = l.vehicle_id
         LEFT JOIN drivers d ON d.id = l.driver_id
         LEFT JOIN users u ON u.id = d.user_id
         WHERE l.fuel_date BETWEEN ? AND ? ORDER BY l.fuel_date`,
        [f, t]
      );
      const kmpl = rows.filter((r) => r.km_per_liter !== null);
      return {
        columns: [
          { key: 'fuel_date', header: 'Date', width: 14 },
          { key: 'plate_number', header: 'Vehicle', width: 11 },
          { key: 'driver_name', header: 'Driver', width: 16 },
          { key: 'station', header: 'Station', width: 14 },
          { key: 'liters', header: 'Liters', width: 8, type: 'number', sum: true },
          { key: 'price_per_liter', header: 'Price/L', width: 8, type: 'money' },
          { key: 'total_cost', header: 'Total cost', width: 11, type: 'money', sum: true },
          { key: 'odometer', header: 'Odometer', width: 9, type: 'number' },
          { key: 'km_per_liter', header: 'km/L', width: 7, type: 'number' },
          { key: 'flagged', header: 'Flagged', width: 7 },
        ],
        rows,
        summary: [
          { label: 'Fill-ups', value: rows.length, type: 'number' },
          { label: 'Total liters', value: round2(sum(rows, 'liters')), type: 'number' },
          { label: 'Total cost', value: round2(sum(rows, 'total_cost')), type: 'money' },
          { label: 'Average km/L', value: kmpl.length ? round2(sum(kmpl, 'km_per_liter') / kmpl.length) : 0, type: 'number' },
          { label: 'Flagged fill-ups', value: rows.filter((r) => r.flagged === 'Yes').length, type: 'number' },
        ],
      };
    },
  },

  maintenance: {
    title: 'Maintenance Report', roles: [A, F, N, M], dateFilter: true,
    async build({ from, to }) {
      const [f, t] = range(from, to);
      const [rows] = await pool.query(
        `SELECT w.wo_no, v.plate_number, w.order_type, w.title, w.status, m.full_name AS mechanic_name,
                w.labor_cost, w.parts_cost, w.external_cost, w.total_cost,
                DATE_FORMAT(w.opened_at, '%Y-%m-%d') AS opened_at,
                DATE_FORMAT(w.completed_at, '%Y-%m-%d') AS completed_at
         FROM work_orders w
         JOIN vehicles v ON v.id = w.vehicle_id
         LEFT JOIN users m ON m.id = w.mechanic_id
         WHERE w.opened_at BETWEEN ? AND ? ORDER BY w.opened_at`,
        [f, t]
      );
      return {
        columns: [
          { key: 'wo_no', header: 'Work order', width: 13 },
          { key: 'plate_number', header: 'Vehicle', width: 11 },
          { key: 'order_type', header: 'Type', width: 10 },
          { key: 'title', header: 'Description', width: 26 },
          { key: 'status', header: 'Status', width: 11 },
          { key: 'mechanic_name', header: 'Mechanic', width: 15 },
          { key: 'labor_cost', header: 'Labor', width: 10, type: 'money', sum: true },
          { key: 'parts_cost', header: 'Parts', width: 10, type: 'money', sum: true },
          { key: 'external_cost', header: 'External', width: 10, type: 'money', sum: true },
          { key: 'total_cost', header: 'Total', width: 11, type: 'money', sum: true },
          { key: 'opened_at', header: 'Opened', width: 10 },
          { key: 'completed_at', header: 'Completed', width: 10 },
        ],
        rows,
        summary: [
          { label: 'Work orders', value: rows.length, type: 'number' },
          { label: 'Completed', value: rows.filter((r) => r.status === 'completed').length, type: 'number' },
          { label: 'Total cost', value: round2(sum(rows, 'total_cost')), type: 'money' },
        ],
      };
    },
  },

  trips: {
    title: 'Trip Report', roles: [A, F, N], dateFilter: true,
    async build({ from, to }) {
      const [rows] = await pool.query(
        `SELECT tr.request_no, tr.trip_date, dep.name AS department, u.full_name AS requester, tr.destination,
                v.plate_number, du.full_name AS driver_name, tr.status, t.distance, tr.passenger_count
         FROM trip_requests tr
         JOIN users u ON u.id = tr.requester_id
         LEFT JOIN departments dep ON dep.id = tr.department_id
         LEFT JOIN trips t ON t.request_id = tr.id
         LEFT JOIN vehicles v ON v.id = tr.vehicle_id
         LEFT JOIN drivers d ON d.id = tr.driver_id
         LEFT JOIN users du ON du.id = d.user_id
         WHERE tr.trip_date BETWEEN ? AND ? ORDER BY tr.trip_date, tr.id`,
        [from, to]
      );
      return {
        columns: [
          { key: 'request_no', header: 'Request', width: 13 },
          { key: 'trip_date', header: 'Date', width: 10 },
          { key: 'department', header: 'Department', width: 20 },
          { key: 'requester', header: 'Requester', width: 16 },
          { key: 'destination', header: 'Destination', width: 15 },
          { key: 'plate_number', header: 'Vehicle', width: 11 },
          { key: 'driver_name', header: 'Driver', width: 15 },
          { key: 'status', header: 'Status', width: 14 },
          { key: 'passenger_count', header: 'Pax', width: 5, type: 'number' },
          { key: 'distance', header: 'km', width: 7, type: 'number', sum: true },
        ],
        rows,
        summary: [
          { label: 'Requests', value: rows.length, type: 'number' },
          { label: 'Completed trips', value: rows.filter((r) => r.status === 'completed').length, type: 'number' },
          { label: 'Total distance (km)', value: sum(rows, 'distance'), type: 'number' },
        ],
      };
    },
  },

  'cost-per-km': {
    title: 'Cost per Kilometer Report', roles: [A, F, N], dateFilter: true,
    async build({ from, to }) {
      const result = await computeCostPerKm(from, to);
      return {
        columns: [
          { key: 'rank', header: 'Rank', width: 5, type: 'number' },
          { key: 'plate_number', header: 'Vehicle', width: 11 },
          { key: 'vehicle', header: 'Make / model', width: 17 },
          { key: 'fuel_cost', header: 'Fuel', width: 10, type: 'money', sum: true },
          { key: 'maintenance_cost', header: 'Maintenance', width: 11, type: 'money', sum: true },
          { key: 'insurance_cost', header: 'Insurance', width: 10, type: 'money', sum: true },
          { key: 'driver_cost', header: 'Driver', width: 10, type: 'money', sum: true },
          { key: 'depreciation', header: 'Depreciation', width: 11, type: 'money', sum: true },
          { key: 'total_cost', header: 'Total', width: 11, type: 'money', sum: true },
          { key: 'distance', header: 'km', width: 8, type: 'number', sum: true },
          { key: 'cost_per_km', header: 'Cost / km', width: 9, type: 'money' },
        ],
        rows: result.data,
        summary: [
          { label: 'Total cost', value: result.summary.total_cost, type: 'money' },
          { label: 'Total distance (km)', value: result.summary.total_distance, type: 'number' },
          { label: 'Fleet average cost / km', value: result.summary.avg_cost_per_km ?? 0, type: 'money' },
        ],
      };
    },
  },

  drivers: {
    title: 'Driver Report', roles: [A, F, N], dateFilter: true,
    async build({ from, to }) {
      const [f, t] = range(from, to);
      const [rows] = await pool.query(
        `SELECT u.full_name, d.employee_id, d.license_number, d.license_expiry, d.status,
           (SELECT COUNT(*) FROM trips x WHERE x.driver_id = d.id AND x.status = 'completed' AND x.end_time BETWEEN ? AND ?) AS trips,
           (SELECT COALESCE(SUM(x.distance), 0) FROM trips x WHERE x.driver_id = d.id AND x.status = 'completed' AND x.end_time BETWEEN ? AND ?) AS km,
           (SELECT ROUND(AVG(fb.rating), 2) FROM feedback fb WHERE fb.driver_id = d.id AND fb.created_at BETWEEN ? AND ?) AS avg_rating,
           (SELECT COUNT(*) FROM traffic_fines tf WHERE tf.driver_id = d.id AND tf.fine_date BETWEEN ? AND ?) AS fines,
           (SELECT COUNT(*) FROM incidents i WHERE i.driver_id = d.id AND i.incident_date BETWEEN ? AND ?) AS incidents,
           (SELECT COALESCE(SUM(s.overtime_hours), 0) FROM driver_shifts s WHERE s.driver_id = d.id AND s.shift_date BETWEEN ? AND ?) AS overtime_hours,
           d.safety_score
         FROM drivers d JOIN users u ON u.id = d.user_id ORDER BY u.full_name`,
        [f, t, f, t, f, t, f, t, f, t, from, to]
      );
      return {
        columns: [
          { key: 'full_name', header: 'Driver', width: 17 },
          { key: 'employee_id', header: 'Employee ID', width: 11 },
          { key: 'license_number', header: 'License', width: 14 },
          { key: 'license_expiry', header: 'License expiry', width: 11 },
          { key: 'status', header: 'Status', width: 8 },
          { key: 'trips', header: 'Trips', width: 6, type: 'number', sum: true },
          { key: 'km', header: 'km', width: 8, type: 'number', sum: true },
          { key: 'avg_rating', header: 'Rating', width: 7, type: 'number' },
          { key: 'fines', header: 'Fines', width: 6, type: 'number', sum: true },
          { key: 'incidents', header: 'Incidents', width: 8, type: 'number', sum: true },
          { key: 'overtime_hours', header: 'Overtime h', width: 9, type: 'number', sum: true },
          { key: 'safety_score', header: 'Safety score', width: 9, type: 'number' },
        ],
        rows,
        summary: [
          { label: 'Drivers', value: rows.length, type: 'number' },
          { label: 'Trips completed', value: sum(rows, 'trips'), type: 'number' },
          { label: 'Total distance (km)', value: sum(rows, 'km'), type: 'number' },
        ],
      };
    },
  },

  'department-usage': {
    title: 'Department Usage Report', roles: [A, F, N], dateFilter: true,
    async build({ from, to }) {
      const [rows] = await pool.query(
        `SELECT dep.name AS department,
           (SELECT COUNT(*) FROM trip_requests tr WHERE tr.department_id = dep.id AND tr.trip_date BETWEEN ? AND ?) AS requests,
           (SELECT COUNT(*) FROM trip_requests tr WHERE tr.department_id = dep.id AND tr.status = 'completed' AND tr.trip_date BETWEEN ? AND ?) AS completed,
           (SELECT COALESCE(SUM(t.distance), 0) FROM trips t JOIN trip_requests tr ON tr.id = t.request_id
              WHERE tr.department_id = dep.id AND t.status = 'completed' AND tr.trip_date BETWEEN ? AND ?) AS km,
           (SELECT COALESCE(SUM(e.amount), 0) FROM expenses e WHERE e.department_id = dep.id AND e.expense_date BETWEEN ? AND ?) AS spent,
           COALESCE((SELECT b.amount FROM department_budgets b WHERE b.department_id = dep.id AND b.fiscal_year = ?), 0) AS budget
         FROM departments dep ORDER BY dep.name`,
        [from, to, from, to, from, to, from, to, Number(to.slice(0, 4))]
      );
      const data = rows.map((r) => ({
        ...r,
        percent_used: Number(r.budget) > 0 ? round2((Number(r.spent) / Number(r.budget)) * 100) : null,
      }));
      return {
        columns: [
          { key: 'department', header: 'Department', width: 30 },
          { key: 'requests', header: 'Requests', width: 9, type: 'number', sum: true },
          { key: 'completed', header: 'Completed', width: 9, type: 'number', sum: true },
          { key: 'km', header: 'km', width: 9, type: 'number', sum: true },
          { key: 'spent', header: 'Spent', width: 13, type: 'money', sum: true },
          { key: 'budget', header: 'Annual budget', width: 14, type: 'money' },
          { key: 'percent_used', header: '% used', width: 8, type: 'number' },
        ],
        rows: data,
        summary: [
          { label: 'Total requests', value: sum(data, 'requests'), type: 'number' },
          { label: 'Total spent', value: round2(sum(data, 'spent')), type: 'money' },
        ],
      };
    },
  },

  expenses: {
    title: 'Expense Report', roles: [A, F, N], dateFilter: true,
    async build({ from, to }) {
      const [rows] = await pool.query(
        `SELECT DATE_FORMAT(expense_date, '%Y-%m') AS month, category, COUNT(*) AS entries, SUM(amount) AS total
         FROM expenses WHERE expense_date BETWEEN ? AND ?
         GROUP BY month, category ORDER BY month, category`,
        [from, to]
      );
      return {
        columns: [
          { key: 'month', header: 'Month', width: 10 },
          { key: 'category', header: 'Category', width: 14 },
          { key: 'entries', header: 'Entries', width: 8, type: 'number', sum: true },
          { key: 'total', header: 'Total', width: 14, type: 'money', sum: true },
        ],
        rows,
        summary: [
          { label: 'Entries', value: sum(rows, 'entries'), type: 'number' },
          { label: 'Total expenses', value: round2(sum(rows, 'total')), type: 'money' },
        ],
      };
    },
  },

  inventory: {
    title: 'Spare Parts Inventory Report', roles: [A, F, N, M, S], dateFilter: false,
    async build() {
      const [rows] = await pool.query(
        `SELECT part_no, name, category, unit, quantity, min_level, unit_cost, quantity * unit_cost AS stock_value,
                IF(quantity <= min_level, 'Low', 'OK') AS stock_status, location
         FROM spare_parts ORDER BY name`
      );
      return {
        columns: [
          { key: 'part_no', header: 'Part no.', width: 12 },
          { key: 'name', header: 'Name', width: 24 },
          { key: 'category', header: 'Category', width: 13 },
          { key: 'unit', header: 'Unit', width: 6 },
          { key: 'quantity', header: 'Qty', width: 7, type: 'number', sum: true },
          { key: 'min_level', header: 'Min', width: 6, type: 'number' },
          { key: 'unit_cost', header: 'Unit cost', width: 11, type: 'money' },
          { key: 'stock_value', header: 'Value', width: 12, type: 'money', sum: true },
          { key: 'stock_status', header: 'Status', width: 8 },
          { key: 'location', header: 'Location', width: 11 },
        ],
        rows,
        summary: [
          { label: 'Parts', value: rows.length, type: 'number' },
          { label: 'Low-stock parts', value: rows.filter((r) => r.stock_status === 'Low').length, type: 'number' },
          { label: 'Stock value', value: round2(sum(rows, 'stock_value')), type: 'money' },
        ],
      };
    },
  },
};

export const REPORT_KEYS = Object.keys(REPORTS);

export async function buildReport(key, from, to) {
  const def = REPORTS[key];
  const result = await def.build({ from, to });

  const numeric = result.columns.filter((c) => c.type === 'money' || c.type === 'number');
  const rows = result.rows.map((r) => {
    const out = { ...r };
    numeric.forEach((c) => { out[c.key] = out[c.key] === null || out[c.key] === undefined ? null : Number(out[c.key]); });
    return out;
  });

  return {
    key,
    title: def.title,
    subtitle: def.dateFilter ? `Period: ${from} to ${to}` : `As of ${todayStr()}`,
    date_filter: def.dateFilter,
    from,
    to,
    columns: result.columns,
    rows,
    summary: result.summary,
  };
}