import pool from '../config/db.js';
import { raiseAlert } from '../services/alertService.js';
import { checkBudget } from '../services/budgetService.js';
import { serviceState } from '../services/maintenanceService.js';
import { tireState, batteryState } from '../services/lifecycleService.js';
import { persistScores } from '../services/scoreService.js';
import { SPEED_LIMIT } from '../services/gpsService.js';

const bucket = (days) => (days < 0 ? 'expired' : days <= 7 ? 7 : days <= 15 ? 15 : 30);

async function checkDocuments() {
  await pool.query(
    `UPDATE alerts a JOIN vehicle_documents d ON a.ref_key LIKE CONCAT('doc-', d.id, '-%')
     SET a.is_resolved = 1
     WHERE a.alert_type = 'document' AND a.is_resolved = 0
       AND (d.expiry_date IS NULL OR d.expiry_date > DATE_ADD(CURDATE(), INTERVAL 30 DAY))`
  );
  const [docs] = await pool.query(
    `SELECT d.id, d.doc_type, d.expiry_date, d.vehicle_id, v.plate_number,
            DATEDIFF(d.expiry_date, CURDATE()) AS days_left
     FROM vehicle_documents d JOIN vehicles v ON v.id = d.vehicle_id
     WHERE d.expiry_date IS NOT NULL AND d.expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)`
  );
  let created = 0;
  for (const d of docs) {
    const days = Number(d.days_left);
    const expired = days < 0;
    const ok = await raiseAlert({
      type: 'document',
      severity: expired || days <= 7 ? 'danger' : 'warning',
      vehicleId: d.vehicle_id,
      title: expired ? 'notif.docExpired' : 'notif.docExpiring',
      message: expired ? 'notif.docExpiredMsg' : 'notif.docExpiringMsg',
      params: { plate: d.plate_number, doc: d.doc_type, days: Math.abs(days), date: d.expiry_date },
      refKey: `doc-${d.id}-${bucket(days)}-${d.expiry_date}`,
      link: '/vehicle-documents',
    });
    if (ok) created += 1;
  }
  return created;
}

async function checkLicenses() {
  await pool.query(
    `UPDATE alerts a JOIN drivers d ON a.ref_key LIKE CONCAT('lic-', d.id, '-%')
     SET a.is_resolved = 1
     WHERE a.alert_type = 'license' AND a.is_resolved = 0 AND d.license_expiry > DATE_ADD(CURDATE(), INTERVAL 30 DAY)`
  );
  const [rows] = await pool.query(
    `SELECT d.id, d.user_id, d.license_expiry, u.full_name, DATEDIFF(d.license_expiry, CURDATE()) AS days_left
     FROM drivers d JOIN users u ON u.id = d.user_id
     WHERE d.status <> 'inactive' AND d.license_expiry <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)`
  );
  let created = 0;
  for (const d of rows) {
    const days = Number(d.days_left);
    const expired = days < 0;
    const ok = await raiseAlert({
      type: 'license',
      severity: expired || days <= 7 ? 'danger' : 'warning',
      title: expired ? 'notif.licenseExpired' : 'notif.licenseExpiring',
      message: expired ? 'notif.licenseExpiredMsg' : 'notif.licenseExpiringMsg',
      params: { driver: d.full_name, days: Math.abs(days), date: d.license_expiry },
      refKey: `lic-${d.id}-${bucket(days)}-${d.license_expiry}`,
      userIds: [d.user_id],
      link: '/drivers',
    });
    if (ok) created += 1;
  }
  return created;
}

async function checkServices() {
  const [rows] = await pool.query(
    `SELECT ms.*, v.plate_number, v.current_odometer,
            DATEDIFF(DATE_ADD(ms.last_service_date, INTERVAL ms.interval_days DAY), CURDATE()) AS days_remaining
     FROM maintenance_schedules ms JOIN vehicles v ON v.id = ms.vehicle_id
     WHERE ms.is_active = 1`
  );
  let created = 0;
  for (const s of rows.map(serviceState)) {
    if (s.state === 'ok') continue;
    const ok = await raiseAlert({
      type: 'service_due',
      severity: s.state === 'overdue' ? 'danger' : 'warning',
      vehicleId: s.vehicle_id,
      title: s.state === 'overdue' ? 'notif.serviceOverdue' : 'notif.serviceDue',
      message: 'notif.serviceDueMsg',
      params: { plate: s.plate_number, service: s.service_name, km: s.km_remaining, days: s.days_remaining },
      refKey: `svc-${s.id}-${s.state}-${s.last_service_km}`,
      roles: ['fleet_manager', 'mechanic'],
      link: '/maintenance-schedules',
    });
    if (ok) created += 1;
  }
  return created;
}

async function checkWarranties() {
  const [rows] = await pool.query(
    `SELECT vq.id, vq.warranty_end, DATEDIFF(vq.warranty_end, CURDATE()) AS days_left,
            v.id AS vehicle_id, v.plate_number, ve.name AS vendor_name
     FROM vendor_quotes vq
     JOIN work_orders w ON w.id = vq.work_order_id
     JOIN vehicles v ON v.id = w.vehicle_id
     JOIN vendors ve ON ve.id = vq.vendor_id
     WHERE vq.is_approved = 1 AND vq.warranty_end BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)`
  );
  let created = 0;
  for (const w of rows) {
    const ok = await raiseAlert({
      type: 'warranty',
      vehicleId: w.vehicle_id,
      title: 'notif.warrantyExpiring',
      message: 'notif.warrantyExpiringMsg',
      params: { plate: w.plate_number, vendor: w.vendor_name, days: Number(w.days_left), date: w.warranty_end },
      refKey: `war-${w.id}-${w.warranty_end}`,
      roles: ['fleet_manager', 'mechanic'],
      link: '/vendors',
    });
    if (ok) created += 1;
  }
  return created;
}

async function checkTires() {
  const [rows] = await pool.query(
    `SELECT t.*, v.plate_number, v.current_odometer AS vehicle_odometer
     FROM tires t LEFT JOIN vehicles v ON v.id = t.vehicle_id
     WHERE t.status IN ('mounted', 'in_stock')`
  );
  let created = 0;
  for (const t of rows.map(tireState)) {
    if (t.rotation_due) {
      const ok = await raiseAlert({
        type: 'tire_rotation',
        vehicleId: t.vehicle_id,
        title: 'notif.tireRotation',
        message: 'notif.tireRotationMsg',
        params: { plate: t.plate_number, serial: t.serial_number, km: t.km_since_rotation },
        refKey: `tire-rot-${t.id}-${t.last_rotation_km}`,
        roles: ['mechanic', 'fleet_manager'],
        link: '/tires',
      });
      if (ok) created += 1;
    }
    if (t.replace_recommended) {
      const ok = await raiseAlert({
        type: 'tire_replace',
        severity: 'danger',
        vehicleId: t.vehicle_id,
        title: 'notif.tireReplace',
        message: 'notif.tireReplaceMsg',
        params: { plate: t.plate_number || '-', serial: t.serial_number, km: t.total_km },
        refKey: `tire-rep-${t.id}`,
        roles: ['mechanic', 'fleet_manager'],
        link: '/tires',
      });
      if (ok) created += 1;
    }
  }
  return created;
}

async function checkBatteries() {
  const [rows] = await pool.query(
    `SELECT b.*, v.plate_number,
            DATEDIFF(DATE_ADD(b.installed_date, INTERVAL b.replace_after_months MONTH), CURDATE()) AS days_to_replace,
            DATEDIFF(b.warranty_end, CURDATE()) AS warranty_days_left
     FROM batteries b LEFT JOIN vehicles v ON v.id = b.vehicle_id`
  );
  let created = 0;
  for (const b of rows.map(batteryState)) {
    if (b.state !== 'ok') {
      const ok = await raiseAlert({
        type: 'battery',
        severity: b.state === 'replace_due' ? 'danger' : 'warning',
        vehicleId: b.vehicle_id,
        title: 'notif.batteryDue',
        message: 'notif.batteryDueMsg',
        params: { plate: b.plate_number, serial: b.serial_number, days: b.days_to_replace },
        refKey: `bat-${b.id}-${b.state}`,
        roles: ['mechanic', 'fleet_manager'],
        link: '/batteries',
      });
      if (ok) created += 1;
    }
    if (b.warranty_expiring) {
      const ok = await raiseAlert({
        type: 'battery',
        vehicleId: b.vehicle_id,
        title: 'notif.batteryWarranty',
        message: 'notif.batteryWarrantyMsg',
        params: { plate: b.plate_number || '-', serial: b.serial_number, days: b.warranty_days_left },
        refKey: `bat-war-${b.id}-${b.warranty_end}`,
        roles: ['mechanic', 'fleet_manager'],
        link: '/batteries',
      });
      if (ok) created += 1;
    }
  }
  return created;
}

async function checkBudgets() {
  const [rows] = await pool.query('SELECT DISTINCT department_id FROM department_budgets WHERE fiscal_year = YEAR(CURDATE())');
  for (const r of rows) await checkBudget(pool, r.department_id);
  return rows.length;
}

export async function runDailyChecks() {
  const results = {};
  const steps = [
    ['documents', checkDocuments], ['licenses', checkLicenses], ['services', checkServices],
    ['warranties', checkWarranties], ['tires', checkTires], ['batteries', checkBatteries], ['budgets', checkBudgets],
  ];
  for (const [name, fn] of steps) {
    try {
      results[name] = await fn();
    } catch (err) {
      results[name] = `failed: ${err.message}`;
      console.error(`Check ${name} failed:`, err.message);
    }
  }
  console.log('🔔 Daily checks done:', JSON.stringify(results));
  return results;
}

export async function runHousekeeping() {
  await pool.query("UPDATE fuel_vouchers SET status = 'expired' WHERE status IN ('issued', 'approved') AND expiry_date < CURDATE()");
  await pool.query("UPDATE gate_passes SET status = 'expired' WHERE status = 'active' AND expires_at < NOW()");
}

export async function runNightly() {
  await pool.query('DELETE FROM gps_positions WHERE recorded_at < DATE_SUB(NOW(), INTERVAL 7 DAY) AND speed <= ?', [SPEED_LIMIT]);
  await pool.query('DELETE FROM gps_positions WHERE recorded_at < DATE_SUB(NOW(), INTERVAL 90 DAY)');
  await persistScores();
}