import pool from '../config/db.js';
import { computeDepreciation } from '../utils/depreciation.js';
import { round2 } from '../utils/values.js';

const asMap = (rows, key = 'cost') => new Map(rows.map((r) => [r.vehicle_id, Number(r[key])]));

export async function computeCostPerKm(from, to) {
  const f = `${from} 00:00:00`;
  const t = `${to} 23:59:59`;

  const [vehicles] = await pool.query('SELECT * FROM vehicles ORDER BY plate_number');
  const [fuel] = await pool.query(
    `SELECT vehicle_id, SUM(total_cost) AS cost, COALESCE(SUM(km_since_last), 0) AS km
     FROM fuel_logs WHERE fuel_date BETWEEN ? AND ? GROUP BY vehicle_id`,
    [f, t]
  );
  const [maintenance] = await pool.query(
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

  const fuelCost = asMap(fuel);
  const fuelKm = asMap(fuel, 'km');
  const maintCost = asMap(maintenance);
  const insCost = asMap(insurance);
  const driverCost = asMap(drivers);
  const tripKm = asMap(trips, 'km');
  const years = Math.max((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / (365.25 * 86400000), 0);

  const list = vehicles.map((v) => {
    const dep = computeDepreciation(v);
    const depreciation = v.purchase_date && v.purchase_date <= to ? round2(dep.annual_depreciation * years) : 0;
    const total = round2(
      (fuelCost.get(v.id) || 0) + (maintCost.get(v.id) || 0) + (insCost.get(v.id) || 0) + (driverCost.get(v.id) || 0) + depreciation
    );
    const distance = Math.max(tripKm.get(v.id) || 0, fuelKm.get(v.id) || 0);
    return {
      vehicle_id: v.id,
      plate_number: v.plate_number,
      vehicle: `${v.make} ${v.model}`,
      fuel_cost: fuelCost.get(v.id) || 0,
      maintenance_cost: maintCost.get(v.id) || 0,
      insurance_cost: insCost.get(v.id) || 0,
      driver_cost: driverCost.get(v.id) || 0,
      depreciation,
      total_cost: total,
      distance,
      cost_per_km: distance > 0 ? round2(total / distance) : null,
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
  return {
    data: list,
    summary: { total_cost: totalCost, total_distance: totalKm, avg_cost_per_km: totalKm > 0 ? round2(totalCost / totalKm) : null },
  };
}