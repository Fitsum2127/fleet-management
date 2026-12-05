import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import PDFDocument from 'pdfkit';
import pool from '../config/db.js';
import { createGatePass } from '../services/tripService.js';
import { adjustStock } from '../services/stockService.js';
import { checkBudget } from '../services/budgetService.js';
import { persistScores } from '../services/scoreService.js';
import { runDailyChecks } from '../jobs/alertJobs.js';
import { tempNumber, formatNumber } from '../utils/numbering.js';
import { CHECKLIST, CRITICAL_KEYS } from '../utils/inspection.js';

const PASSWORD = 'Password@123';
const Y = new Date().getFullYear();

const FLEET_TABLES = [
  'vehicles', 'vehicle_documents', 'drivers', 'driver_leaves', 'driver_shifts', 'trip_requests', 'trip_approvals',
  'trips', 'per_diems', 'gate_passes', 'gate_logs', 'shuttle_routes', 'shuttle_schedules', 'fuel_quotas',
  'fuel_vouchers', 'fuel_logs', 'fuel_flags', 'inspections', 'inspection_items', 'vendors', 'spare_parts',
  'maintenance_schedules', 'work_orders', 'work_order_parts', 'parts_requests', 'stock_movements',
  'purchase_requests', 'vendor_quotes', 'tires', 'tire_history', 'batteries', 'incidents', 'insurance_claims',
  'claim_history', 'traffic_fines', 'department_budgets', 'expenses', 'feedback', 'gps_routes', 'gps_positions',
  'geofences', 'alerts', 'announcements', 'contact_messages', 'driver_score_history',
];

// ---------- helpers ----------
let seedState = 20260101;
const rand = () => {
  seedState = (seedState + 0x6d2b79f5) | 0;
  let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rint = (a, b) => Math.floor(rand() * (b - a + 1)) + a;
const rfloat = (a, b) => rand() * (b - a) + a;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (daysAgo, h = 8, m = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(h, m, 0, 0);
  return d;
};
const dayStr = (daysAgo) => ymd(at(daysAgo));
const plusHours = (d, h) => new Date(d.getTime() + h * 3600000);

async function ins(table, row) {
  const cols = Object.keys(row);
  const [r] = await pool.query(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    cols.map((c) => row[c])
  );
  return r.insertId;
}

function makeSamplePdf() {
  const dir = path.join(process.cwd(), 'uploads', 'documents');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'sample-document.pdf');
  return new Promise((resolve) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const stream = fs.createWriteStream(file);
    doc.pipe(stream);
    doc.fontSize(20).text('Hawassa University Fleet Management');
    doc.moveDown().fontSize(12).text('Sample vehicle document (demo data). Upload real documents from the Vehicle Documents page.');
    doc.end();
    stream.on('finish', resolve);
  });
}

// ---------- reference data ----------
const VEH = [
  ['ET-HU-0001', 'Toyota', 'Hilux', 'pickup', 'diesel', 5, 80, 9, 2021, 3200000, 'TRD'],
  ['ET-HU-0002', 'Toyota', 'Land Cruiser Prado', 'suv', 'diesel', 7, 87, 7, 2020, 6500000, 'TRD'],
  ['ET-HU-0003', 'Toyota', 'Hiace', 'minibus', 'diesel', 14, 70, 8, 2019, 3800000, 'TRD'],
  ['ET-HU-0004', 'Toyota', 'Corolla', 'sedan', 'petrol', 5, 50, 11, 2022, 2400000, 'TRD'],
  ['ET-HU-0005', 'Toyota', 'Coaster', 'bus', 'diesel', 30, 90, 5, 2018, 7200000, 'TRD'],
  ['ET-HU-0006', 'Isuzu', 'NPR', 'truck', 'diesel', 3, 100, 5.5, 2017, 4100000, 'TRD'],
  ['ET-HU-0007', 'Hyundai', 'H1', 'minibus', 'diesel', 9, 75, 8.5, 2021, 3600000, 'TRD'],
  ['ET-HU-0008', 'Toyota', 'Hilux Double Cab', 'pickup', 'diesel', 5, 80, 9.2, 2022, 3500000, 'IOT'],
  ['ET-HU-0009', 'Mitsubishi', 'L200', 'pickup', 'diesel', 5, 75, 9, 2020, 3000000, 'IOT'],
  ['ET-HU-0010', 'Toyota', 'Land Cruiser 79', 'suv', 'diesel', 5, 90, 6.5, 2019, 5800000, 'AGR'],
  ['ET-HU-0011', 'Isuzu', 'D-Max', 'pickup', 'diesel', 5, 76, 9, 2021, 3100000, 'AGR'],
  ['ET-HU-0012', 'Toyota', 'Land Cruiser Ambulance', 'ambulance', 'diesel', 5, 93, 6.5, 2020, 7500000, 'CMHS'],
  ['ET-HU-0013', 'Nissan', 'Urvan', 'minibus', 'diesel', 14, 70, 8, 2018, 3300000, 'CBE'],
  ['ET-HU-0014', 'Toyota', 'Hiace Staff Shuttle', 'minibus', 'diesel', 14, 70, 8, 2017, 3500000, 'CNCS'],
  ['ET-HU-0015', 'Suzuki', 'Alto', 'sedan', 'petrol', 4, 35, 14, 2012, 450000, 'TRD'],
];

const DRIVER_NAMES = [
  'Mulugeta Bekele', 'Tadesse Gebre', 'Kebede Alemayehu', 'Alemu Worku', 'Dereje Mekonnen', 'Fikru Assefa',
  'Girma Teshome', 'Habtamu Shiferaw', 'Ibrahim Jemal', 'Lemma Hailu', 'Mesfin Abate', 'Nigussie Tola',
];

const PASSENGERS = [
  'Dr. Alemayehu T.', 'Meron K.', 'Yonas D.', 'Hiwot B.', 'Abel M.', 'Sara G.', 'Kidus A.', 'Rediet W.',
  'Eyob L.', 'Tsion H.', 'Nahom F.', 'Bethel S.', 'Dawit R.', 'Liya T.', 'Samson E.', 'Feven Z.',
];

const STATIONS = ['Oilibya Hawassa', 'TotalEnergies Piazza', 'NOC Tabor', 'Yetebaberut Hawassa', 'Shell Shashemene'];

const DEST = [
  { name: 'Addis Ababa', km: 275, days: 3, type: 'field' },
  { name: 'Shashemene', km: 25, days: 1, type: 'city' },
  { name: 'Dilla', km: 90, days: 1, type: 'field' },
  { name: 'Arba Minch', km: 275, days: 2, type: 'field' },
  { name: 'Adama', km: 210, days: 2, type: 'field' },
  { name: 'Yirgalem', km: 45, days: 1, type: 'city' },
  { name: 'Wolaita Sodo', km: 160, days: 2, type: 'field' },
  { name: 'Hosaena', km: 190, days: 2, type: 'field' },
];

const PURPOSES = [
  'Field research data collection', 'Student practical training visit', 'Official meeting at the Ministry of Education',
  'Delivery of laboratory equipment', 'Entrance exam supervision', 'Agricultural extension field day',
  'Health outreach program', 'Conference attendance', 'Collaboration meeting with partner university',
  'Procurement of teaching materials',
];

const DEPT_CYCLE = ['IOT', 'AGR', 'CMHS', 'CBE', 'CNCS'];
const COMPLETED_V = [0, 2, 3, 5, 6, 8, 9, 10, 11, 12, 0, 3, 5, 6, 8, 9, 10, 11];
const PER_DIEM_RATE = { 'Addis Ababa': 900, Adama: 700, 'Arba Minch': 700, Shashemene: 500, Dilla: 500 };

const names = (n, seed) => Array.from({ length: n }, (_, k) => PASSENGERS[(seed + k) % PASSENGERS.length]).join(', ');
const hoursOf = (start, end) => {
  const m = (t) => { const [h, mi] = t.split(':').map(Number); return h * 60 + mi; };
  let mins = m(end) - m(start);
  if (mins <= 0) mins += 1440;
  const hours = round2(mins / 60);
  return { hours, overtime: round2(Math.max(hours - 8, 0)) };
};

async function main() {
  if (process.argv.includes('--clean')) {
    const conn = await pool.getConnection();
    try {
      await conn.query('SET FOREIGN_KEY_CHECKS = 0');
      for (const t of FLEET_TABLES) await conn.query(`TRUNCATE TABLE \`${t}\``);
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
      console.log('🧹 Fleet tables cleared');
    } finally {
      conn.release();
    }
  }

  const [[{ n: existing }]] = await pool.query('SELECT COUNT(*) AS n FROM vehicles');
  if (Number(existing) > 0) {
    console.log('ℹ️  Demo data already exists. To rebuild it run: npm run db:seed-demo -- --clean');
    return;
  }

  // ---------- users ----------
  const [deptRows] = await pool.query('SELECT id, code FROM departments');
  const [roleRows] = await pool.query('SELECT id, code FROM roles');
  const deptId = Object.fromEntries(deptRows.map((d) => [d.code, d.id]));
  const roleId = Object.fromEntries(roleRows.map((r) => [r.code, r.id]));
  const hash = await bcrypt.hash(PASSWORD, 10);

  async function ensureUser(email, name, phone, roleCode, deptCode) {
    const [r] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (r.length) return r[0].id;
    return ins('users', {
      full_name: name, email, phone, password_hash: hash, role_id: roleId[roleCode],
      department_id: deptCode ? deptId[deptCode] : null, must_change_password: 0,
    });
  }

  const U = {};
  const demoEmails = {
    admin: 'admin@hawassa.edu.et', fleet: 'fleet@hawassa.edu.et', depthead: 'depthead@hawassa.edu.et',
    driver: 'driver@hawassa.edu.et', mechanic: 'mechanic@hawassa.edu.et', gate: 'gate@hawassa.edu.et',
    finance: 'finance@hawassa.edu.et', store: 'store@hawassa.edu.et',
  };
  for (const [key, email] of Object.entries(demoEmails)) {
    const [r] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (!r.length) throw new Error(`Demo user ${email} not found. Run: npm run db:seed`);
    U[key] = r[0].id;
  }

  const heads = { IOT: U.depthead };
  const headDefs = [
    ['AGR', 'head.agr@hawassa.edu.et', 'Dr. Meseret Haile'], ['CMHS', 'head.cmhs@hawassa.edu.et', 'Dr. Rahel Tilahun'],
    ['CBE', 'head.cbe@hawassa.edu.et', 'Dr. Samuel Girma'], ['CNCS', 'head.cncs@hawassa.edu.et', 'Dr. Abeba Negash'],
  ];
  for (let i = 0; i < headDefs.length; i += 1) {
    const [code, email, name] = headDefs[i];
    heads[code] = await ensureUser(email, name, `+25191200000${i + 1}`, 'department_head', code);
  }
  for (const [code, id] of Object.entries(heads)) {
    await pool.query('UPDATE departments SET head_user_id = ? WHERE id = ?', [id, deptId[code]]);
  }

  const staff = {};
  const staffNames = ['Hana Bekele', 'Lidya Tesfaye', 'Yared Abera', 'Selamawit Dagne', 'Biruk Fikadu'];
  for (let i = 0; i < DEPT_CYCLE.length; i += 1) {
    staff[DEPT_CYCLE[i]] = await ensureUser(
      `staff.${DEPT_CYCLE[i].toLowerCase()}@hawassa.edu.et`, staffNames[i], `+25191300000${i + 1}`, 'department_head', DEPT_CYCLE[i]
    );
  }

  const driverUserIds = [U.driver];
  for (let i = 1; i < DRIVER_NAMES.length; i += 1) {
    driverUserIds.push(await ensureUser(`driver${i + 1}@hawassa.edu.et`, DRIVER_NAMES[i], `+2519110000${pad(i + 10)}`, 'driver', 'TRD'));
  }

  // ---------- plan vehicles, trips, fuel, odometers ----------
  const vehicles = VEH.map((v, i) => ({
    idx: i, plate: v[0], make: v[1], model: v[2], type: v[3], fuel: v[4], seats: v[5], tank: v[6], kpl: v[7],
    year: v[8], price: v[9], dept: v[10], base: 15000 + i * 3000 + (Y - v[8]) * 13000,
    status: [1, 4, 7].includes(i) ? 'in_use' : [12, 13].includes(i) ? 'under_maintenance' : i === 14 ? 'out_of_service' : 'available',
  }));
  const events = vehicles.map(() => []);
  const plans = [];

  for (let i = 0; i < 18; i += 1) {
    const vIdx = COMPLETED_V[i];
    const v = vehicles[vIdx];
    const d = DEST[i % 8];
    const dept = DEPT_CYCLE[i % 5];
    const startDays = 58 - 3 * i;
    const pax = Math.max(1, Math.min(v.seats - 1, 2 + ((i * 2) % 7)));
    const startAt = at(startDays, 8, 15);
    const endAt = at(startDays - (d.days - 1), 17, 20);
    const trip = { status: 'completed', startAt, endAt, dist: d.km * 2 + rint(-6, 24) };
    plans.push({
      flow: i % 3 === 0 ? 'head' : 'staff', dept, dest: d.name, purpose: PURPOSES[i % PURPOSES.length],
      tripDate: dayStr(startDays), returnDate: dayStr(startDays - (d.days - 1)), depTime: '08:00:00', retTime: '17:00:00',
      pax, type: d.type, priority: i === 6 ? 'high' : 'normal', status: 'completed', end: 'assigned', vIdx, dIdx: vIdx % 12,
      estKm: d.km * 2, createdAt: at(startDays + 4, 10, 0), days: d.days, trip, i,
    });
    events[vIdx].push({ kind: 'trip', at: startAt, spec: trip });
  }

  const inProgress = [
    [1, 'IOT', 1, 'Collect laboratory samples in Shashemene', 3],
    [4, 'AGR', 5, 'Student field visit to Yirgalem agricultural site', 22],
    [7, 'CBE', 2, 'Business survey data collection in Dilla', 4],
  ];
  for (const [vIdx, dept, destIdx, purpose, pax] of inProgress) {
    const trip = { status: 'in_progress', startAt: new Date(Date.now() - rint(1, 3) * 3600000), dist: 0 };
    plans.push({
      flow: 'staff', dept, dest: DEST[destIdx].name, purpose, tripDate: dayStr(0), returnDate: dayStr(0),
      depTime: '07:30:00', retTime: '17:00:00', pax, type: DEST[destIdx].type, priority: 'normal', status: 'in_progress',
      end: 'assigned', vIdx, dIdx: vIdx, estKm: DEST[destIdx].km * 2, createdAt: at(2, 10, 0), days: 1, trip,
    });
    events[vIdx].push({ kind: 'trip', at: trip.startAt, spec: trip });
  }

  const assigned = [
    [2, 2, 'CMHS', 0, 3, 5, 9, 'Medical students clinical attachment in Addis Ababa'],
    [9, 9, 'CNCS', 3, 5, 6, 4, 'Biodiversity survey at Lake Abaya'],
    [10, 6, 'IOT', 4, 8, 9, 4, 'Equipment inspection at partner factory in Adama'],
  ];
  for (const [vIdx, dIdx, dept, destIdx, from, to, pax, purpose] of assigned) {
    plans.push({
      flow: 'staff', dept, dest: DEST[destIdx].name, purpose, tripDate: dayStr(-from), returnDate: dayStr(-to),
      depTime: '07:00:00', retTime: '17:00:00', pax, type: 'field', priority: 'normal', status: 'assigned', end: 'assigned',
      vIdx, dIdx, estKm: DEST[destIdx].km * 2, createdAt: at(3, 10, 0), days: to - from + 1, trip: { status: 'scheduled' },
    });
  }

  const other = (o) => plans.push({
    flow: 'staff', depTime: '08:00:00', retTime: '17:00:00', type: 'field', priority: 'normal', createdAt: at(1, 11, 0), ...o,
  });
  other({ flow: 'emergency', dept: 'CMHS', dest: 'Addis Ababa (Tikur Anbessa Hospital)', purpose: 'Emergency patient referral transfer', tripDate: dayStr(0), returnDate: dayStr(-1), pax: 3, priority: 'emergency', status: 'pending_fleet_manager', end: 'pending_fm', estKm: 550, createdAt: at(0, 7, 0) });
  other({ dept: 'IOT', dest: 'Addis Ababa', purpose: 'Attend national research conference', tripDate: dayStr(-6), returnDate: dayStr(-8), pax: 3, status: 'pending_fleet_manager', end: 'pending_fm', estKm: 550, passengerNames: names(3, 0) });
  other({ dept: 'CBE', dest: 'Addis Ababa', purpose: 'Business school partnership meeting', tripDate: dayStr(-7), returnDate: dayStr(-9), pax: 4, status: 'pending_fleet_manager', end: 'pending_fm', estKm: 550, passengerNames: names(4, 5) });
  other({ dept: 'AGR', dest: 'Arba Minch', purpose: 'Agricultural extension field day', tripDate: dayStr(-10), returnDate: dayStr(-11), pax: 6, status: 'pending_fleet_manager', end: 'pending_fm', estKm: 550 });
  other({ dept: 'IOT', dest: 'Shashemene', purpose: 'Collect laboratory chemicals', tripDate: dayStr(-4), returnDate: dayStr(-4), pax: 2, type: 'city', status: 'pending_dept_head', end: 'pending_head', estKm: 50, createdAt: at(0, 9, 0) });
  other({ dept: 'CNCS', dest: 'Dilla', purpose: 'Soil sampling field work', tripDate: dayStr(-5), returnDate: dayStr(-5), pax: 4, status: 'pending_dept_head', end: 'pending_head', estKm: 180, createdAt: at(0, 9, 30) });
  other({ dept: 'CMHS', dest: 'Yirgalem', purpose: 'Community health outreach', tripDate: dayStr(-3), returnDate: dayStr(-3), pax: 3, type: 'city', status: 'pending_dept_head', end: 'pending_head', estKm: 90, createdAt: at(0, 10, 0) });
  other({ dept: 'CBE', dest: 'Adama', purpose: 'Training workshop attendance', tripDate: dayStr(-9), returnDate: dayStr(-10), pax: 2, status: 'rejected', end: 'rejected_head', estKm: 420, reason: 'Insufficient justification. Please use video conference instead.' });
  other({ dept: 'AGR', dest: 'Addis Ababa', purpose: 'Seed fair exhibition', tripDate: dayStr(-2), returnDate: dayStr(-3), pax: 12, status: 'rejected', end: 'rejected_fm', estKm: 550, reason: 'No vehicle with enough seats available on the requested dates.' });
  other({ dept: 'CNCS', dest: 'Dilla', purpose: 'Field visit (no longer needed)', tripDate: dayStr(-12), returnDate: dayStr(-12), pax: 3, status: 'cancelled', end: 'cancelled', estKm: 180, reason: 'Cancelled by requester' });

  // fuel plans
  const normalFuel = vehicles.map(() => []);
  vehicles.forEach((v, i) => {
    const days = i === 14 ? [78, 66] : [52, 41, 30, 19, 8];
    days.forEach((d) => {
      const spec = { kind: 'fuel', at: at(d + rint(-2, 2), 10, 0), spec: {} };
      normalFuel[i].push(spec);
      events[i].push(spec);
    });
  });
  events[0].push({ kind: 'fuel', at: at(21, 14, 0), spec: { forceLiters: 98 } });
  events[7].push({ kind: 'fuel', at: at(24, 15, 0), spec: { forceLiters: 80 } });
  events[3].push({ kind: 'fuel', at: plusHours(normalFuel[3][2].at, 2), spec: { forceKm: 9, forceLiters: 34 } });
  events[9].push({ kind: 'fuel', at: plusHours(normalFuel[9][3].at, 3), spec: { forceKm: 12, forceLiters: 8 } });

  const finalOdo = [];
  const fuelOut = [];
  vehicles.forEach((v, i) => {
    const list = events[i].sort((a, b) => a.at - b.at);
    let odo = v.base;
    let lastOdo = null;
    let lastAt = null;
    const history = [];
    for (const ev of list) {
      if (ev.kind === 'trip') {
        ev.spec.startOdo = odo;
        odo += ev.spec.dist;
        ev.spec.endOdo = odo;
        continue;
      }
      const s = ev.spec;
      let kmSince;
      if (s.forceKm !== undefined && lastOdo !== null) {
        odo = lastOdo + s.forceKm;
        kmSince = s.forceKm;
      } else {
        odo += rint(260, 480);
        kmSince = lastOdo === null ? null : odo - lastOdo;
      }
      let liters;
      if (s.forceLiters !== undefined) liters = s.forceLiters;
      else if (kmSince === null) liters = round1(v.tank * rfloat(0.5, 0.8));
      else liters = round1(kmSince / (v.kpl * rfloat(0.93, 1.07)));
      const kmpl = kmSince !== null && kmSince > 0 && liters > 0 ? round2(kmSince / liters) : null;
      const last = history.slice(-10);
      const avg = last.length >= 3 ? last.reduce((a, b) => a + b, 0) / last.length : null;

      const flags = [];
      if (liters > v.tank) flags.push(['liters_exceed_tank', `Liters (${liters}) exceed tank capacity (${v.tank})`]);
      if (lastOdo !== null && liters >= 10 && kmSince < 20) flags.push(['low_distance', `Only ${kmSince} km since last fill for ${liters} liters`]);
      if (kmpl !== null && avg !== null && kmpl < avg * 0.6) flags.push(['low_efficiency', `Efficiency ${kmpl} km/l is far below the vehicle average ${round2(avg)} km/l`]);
      if (lastAt !== null) {
        const h = (ev.at - lastAt) / 3600000;
        if (h >= 0 && h < 6) flags.push(['rapid_refill', `Refilled ${round2(h)} hours after the previous fill`]);
      }
      if (kmpl !== null) history.push(kmpl);

      const price = v.fuel === 'diesel' ? round2(rfloat(96, 100)) : round2(rfloat(103, 107));
      fuelOut.push({ vIdx: i, at: ev.at, liters, price, total: round2(liters * price), odo, kmSince, kmpl, flags, station: pick(STATIONS) });
      lastOdo = odo;
      lastAt = ev.at;
    }
    finalOdo[i] = odo;
  });

  // ---------- vehicles ----------
  const vid = [];
  for (const v of vehicles) {
    vid[v.idx] = await ins('vehicles', {
      plate_number: v.plate, make: v.make, model: v.model, chassis_number: `JT${1000000 + v.idx}HU${v.idx}`,
      engine_number: `ENG-${100 + v.idx}`, year: v.year, seats: v.seats, vehicle_type: v.type, fuel_type: v.fuel,
      tank_capacity: v.tank, purchase_date: `${v.year}-03-15`, purchase_price: v.price, salvage_value: v.price * 0.1,
      useful_life_years: 10, current_odometer: finalOdo[v.idx], status: v.status, department_id: deptId[v.dept],
    });
  }

  // ---------- drivers ----------
  const dr = [];
  for (let i = 0; i < 12; i += 1) {
    const expiryDays = i === 5 ? 18 : i === 10 ? -6 : 400 + i * 60;
    const row = {
      employee_id: `HU-DRV-${String(i + 1).padStart(3, '0')}`, license_number: `ET-LIC-1000${pad(i + 1)}`,
      license_grade: ['Grade 3', 'Grade 4', 'Public 1', 'Grade 4'][i % 4], license_expiry: dayStr(-expiryDays),
      address: 'Hawassa, Sidama Region', hire_date: `${2015 + (i % 8)}-0${1 + (i % 9)}-10`,
      assigned_vehicle_id: vid[i], status: 'active',
    };
    const [e] = await pool.query('SELECT id FROM drivers WHERE user_id = ?', [driverUserIds[i]]);
    if (e.length) {
      await pool.query(
        `UPDATE drivers SET employee_id = ?, license_number = ?, license_grade = ?, license_expiry = ?, address = ?,
           hire_date = ?, assigned_vehicle_id = ?, status = ? WHERE id = ?`,
        [row.employee_id, row.license_number, row.license_grade, row.license_expiry, row.address, row.hire_date, row.assigned_vehicle_id, row.status, e[0].id]
      );
      dr[i] = e[0].id;
    } else {
      dr[i] = await ins('drivers', { user_id: driverUserIds[i], ...row });
    }
  }
  const driverOfVehicle = (vIdx) => dr[vIdx <= 11 ? vIdx : 0];

  // ---------- vehicle documents ----------
  await makeSamplePdf();
  const samplePath = '/uploads/documents/sample-document.pdf';
  const docOverrides = { '0|insurance': 12, '3|bolo': 5, '8|insurance': -10, '10|road_permit': 25, '5|insurance': 28 };
  for (const v of vehicles) {
    for (const type of ['libre', 'insurance', 'bolo', 'road_permit']) {
      let expiry = null;
      let issue = null;
      if (type !== 'libre') {
        const days = docOverrides[`${v.idx}|${type}`] ?? rint(60, 330);
        const e = at(-days);
        expiry = ymd(e);
        e.setFullYear(e.getFullYear() - 1);
        issue = ymd(e);
      }
      await ins('vehicle_documents', {
        vehicle_id: vid[v.idx], doc_type: type, doc_number: `${type.toUpperCase().slice(0, 3)}-${v.plate.slice(-4)}`,
        issue_date: issue, expiry_date: expiry, file_path: samplePath, file_name: `${type}-${v.plate}.pdf`, uploaded_by: U.fleet,
      });
    }
  }

  // ---------- vendors, parts ----------
  const vendorIds = {};
  const vendorDefs = [
    ['Hawassa Auto Garage', 'Ato Bekele Lemma', '+251462200101', 'Engines, brakes, suspension'],
    ['Lake Side Motors', 'Ato Samson Girma', '+251462200102', 'General repair and body work'],
    ['Rift Valley Auto Electric', 'Ato Dagim Tesfaye', '+251462200103', 'Auto electrical and air conditioning'],
    ['Abyssinia Tyre and Alignment', 'W/ro Mekdes Alemu', '+251462200104', 'Tyres, balancing and alignment'],
  ];
  for (const [name, contact, phone, spec] of vendorDefs) {
    vendorIds[name] = await ins('vendors', { name, contact_person: contact, phone, email: null, address: 'Hawassa', specialization: spec });
  }

  const partDefs = [
    ['PRT-001', 'Engine oil 15W-40 (20L)', 'Lubricants', 'pail', 14, 5, 9800, 'A1'],
    ['PRT-002', 'Oil filter', 'Filters', 'pcs', 32, 10, 650, 'A2'],
    ['PRT-003', 'Air filter', 'Filters', 'pcs', 25, 8, 900, 'A2'],
    ['PRT-004', 'Fuel filter', 'Filters', 'pcs', 20, 8, 1100, 'A2'],
    ['PRT-005', 'Brake pad set (front)', 'Brakes', 'set', 10, 4, 3200, 'B1'],
    ['PRT-006', 'Brake disc', 'Brakes', 'pcs', 3, 4, 4800, 'B1'],
    ['PRT-007', 'Coolant (5L)', 'Cooling', 'can', 16, 6, 1250, 'B2'],
    ['PRT-008', 'Radiator hose', 'Cooling', 'pcs', 9, 4, 1400, 'B2'],
    ['PRT-009', 'Fan belt', 'Engine', 'pcs', 10, 4, 1150, 'C1'],
    ['PRT-010', 'Spark plug set', 'Engine', 'set', 12, 5, 1800, 'C1'],
    ['PRT-011', 'Wiper blade pair', 'Body', 'pair', 15, 6, 700, 'D1'],
    ['PRT-012', 'Headlight bulb', 'Electrical', 'pcs', 18, 8, 450, 'D2'],
    ['PRT-013', 'Clutch kit', 'Transmission', 'kit', 2, 2, 14500, 'E1'],
    ['PRT-014', 'Shock absorber', 'Suspension', 'pcs', 0, 4, 5200, 'E2'],
  ];
  const part = {};
  for (const [no, name, cat, unit, opening, min, cost, loc] of partDefs) {
    const id = await ins('spare_parts', { part_no: no, name, category: cat, unit, quantity: 0, min_level: min, unit_cost: cost, location: loc });
    part[no] = { id, cost, name };
    if (opening > 0) {
      await adjustStock(pool, { partId: id, delta: opening, unitCost: cost, refType: 'opening', note: 'Opening stock', userId: U.store });
    } else {
      await pool.query(
        `INSERT IGNORE INTO alerts (alert_type, severity, title, message, params, ref_key)
         VALUES ('low_stock', 'warning', 'notif.lowStock', 'notif.lowStockMsg', ?, ?)`,
        [JSON.stringify({ part: name, quantity: 0, min }), `low-stock-${id}`]
      );
    }
  }

  // ---------- trips ----------
  async function appr(requestId, stage, decision, approverId, comment, when) {
    await ins('trip_approvals', { request_id: requestId, stage, decision, approver_id: approverId, comment, created_at: when });
  }

  function stagesFor(p) {
    const headOk = p.flow === 'emergency'
      ? ['department_head', 'approved', null, 'timeline.emergencySkip', 0.1]
      : p.flow === 'head'
        ? ['department_head', 'approved', heads[p.dept], 'timeline.headRequest', 1]
        : ['department_head', 'approved', heads[p.dept], null, 3];
    if (p.end === 'pending_head') return [];
    if (p.end === 'rejected_head') return [['department_head', 'rejected', heads[p.dept], p.reason, 3]];
    const out = [headOk];
    if (p.end === 'assigned') out.push(['fleet_manager', 'assigned', U.fleet, null, 26]);
    if (p.end === 'rejected_fm') out.push(['fleet_manager', 'rejected', U.fleet, p.reason, 26]);
    return out;
  }

  const gateLog = (row) => ins('gate_logs', { scanned_by: U.gate, result: 'valid', reason: null, ...row });
  const rateFor = (dest) => PER_DIEM_RATE[dest] || 600;
  const diemStatuses = ['paid', 'approved', 'pending', 'paid', 'approved'];
  let diemCounter = 0;
  const tripIdByPlan = new Map();

  for (const p of plans) {
    const requester = p.flow === 'staff' ? staff[p.dept] : heads[p.dept];
    const requestId = await ins('trip_requests', {
      request_no: tempNumber(), requester_id: requester, department_id: deptId[p.dept], origin: 'Hawassa',
      destination: p.dest, purpose: p.purpose, trip_date: p.tripDate, return_date: p.returnDate,
      departure_time: p.depTime, return_time: p.retTime, passenger_count: p.pax,
      passenger_names: p.passengerNames || names(Math.min(p.pax, 5), (p.i || 0) * 2), trip_type: p.type,
      priority: p.priority, status: p.status,
      vehicle_id: p.vIdx !== undefined ? vid[p.vIdx] : null, driver_id: p.dIdx !== undefined ? dr[p.dIdx] : null,
      estimated_km: p.estKm || null, rejection_reason: p.reason || null, created_at: p.createdAt,
    });
    await pool.query('UPDATE trip_requests SET request_no = ? WHERE id = ?', [formatNumber('TR', requestId), requestId]);
    await appr(requestId, 'submitted', 'submitted', requester, null, p.createdAt);
    for (const [stage, decision, approver, comment, hours] of stagesFor(p)) {
      await appr(requestId, stage, decision, approver, comment, plusHours(p.createdAt, hours));
    }
    if (!p.trip) continue;

    const t = p.trip;
    const tripId = await ins('trips', {
      request_id: requestId, vehicle_id: vid[p.vIdx], driver_id: dr[p.dIdx],
      start_odometer: t.status === 'scheduled' ? null : t.startOdo,
      end_odometer: t.status === 'completed' ? t.endOdo : null,
      start_time: t.status === 'scheduled' ? null : t.startAt, end_time: t.status === 'completed' ? t.endAt : null,
      distance: t.status === 'completed' ? t.dist : null, passengers: p.pax, status: t.status, created_at: p.createdAt,
    });
    tripIdByPlan.set(p, tripId);
    const pass = await createGatePass(pool, {
      tripId, vehicleId: vid[p.vIdx], driverId: dr[p.dIdx], tripDate: p.tripDate, returnDate: p.returnDate,
    });

    if (t.status === 'completed') {
      await pool.query(
        `UPDATE gate_passes SET status = 'completed', exit_time = ?, entry_time = ?, exit_odometer = ?, entry_odometer = ?,
           exit_scanned_by = ?, entry_scanned_by = ? WHERE id = ?`,
        [t.startAt, t.endAt, t.startOdo, t.endOdo, U.gate, U.gate, pass.id]
      );
      await gateLog({ gate_pass_id: pass.id, vehicle_id: vid[p.vIdx], event: 'exit', odometer: t.startOdo, created_at: t.startAt });
      await gateLog({ gate_pass_id: pass.id, vehicle_id: vid[p.vIdx], event: 'entry', odometer: t.endOdo, created_at: t.endAt });

      if (p.type === 'field' || p.days > 1) {
        const rate = rateFor(p.dest);
        const status = diemStatuses[diemCounter % diemStatuses.length];
        diemCounter += 1;
        const amount = rate * p.days;
        const diemId = await ins('per_diems', {
          driver_id: dr[p.dIdx], trip_id: tripId, destination: p.dest, days: p.days, rate, amount, status,
          approved_by: status === 'pending' ? null : U.finance, created_at: t.endAt,
        });
        if (status !== 'pending') {
          await ins('expenses', {
            department_id: deptId[p.dept], vehicle_id: vid[p.vIdx], category: 'per_diem', amount,
            reference_type: 'per_diem', reference_id: diemId, description: `Per diem: ${p.dest}`,
            expense_date: ymd(t.endAt), created_by: U.finance,
          });
        }
      }
    } else if (t.status === 'in_progress') {
      await pool.query(
        "UPDATE gate_passes SET status = 'exited', exit_time = ?, exit_odometer = ?, exit_scanned_by = ? WHERE id = ?",
        [t.startAt, t.startOdo, U.gate, pass.id]
      );
      await gateLog({ gate_pass_id: pass.id, vehicle_id: vid[p.vIdx], event: 'exit', odometer: t.startOdo, created_at: t.startAt });
    }
  }
  await gateLog({ vehicle_id: null, event: 'rejected', result: 'invalid', reason: 'expired', odometer: 0, created_at: plusHours(new Date(), -3) });
  await gateLog({ vehicle_id: null, event: 'rejected', result: 'invalid', reason: 'invalid', odometer: 0, created_at: plusHours(new Date(), -2) });

  // ---------- inspections ----------
  async function inspect({ vIdx, dIdx, tripId = null, type, odo, createdAt, problems = [], notes = null }) {
    const critical = problems.some((x) => CRITICAL_KEYS.has(x.key));
    const id = await ins('inspections', {
      vehicle_id: vid[vIdx], driver_id: dr[dIdx], trip_id: tripId, inspection_type: type, odometer: odo,
      has_critical_failure: critical ? 1 : 0, notes, created_at: createdAt,
    });
    for (const it of CHECKLIST) {
      const prob = problems.find((x) => x.key === it.key);
      await ins('inspection_items', {
        inspection_id: id, item_key: it.key, is_critical: it.critical ? 1 : 0, result: prob ? 'problem' : 'ok', note: prob ? prob.note : null,
      });
    }
    return id;
  }
  for (const p of plans) {
    if (!p.trip || p.trip.status === 'scheduled') continue;
    const tripId = tripIdByPlan.get(p);
    const doInspect = p.trip.status === 'in_progress' || p.i % 3 === 0;
    if (!doInspect) continue;
    await inspect({
      vIdx: p.vIdx, dIdx: p.dIdx, tripId, type: 'pre_trip', odo: p.trip.startOdo, createdAt: plusHours(p.trip.startAt, -0.5),
      problems: p.i === 6 ? [{ key: 'wipers', note: 'Left wiper streaks' }] : [],
    });
    if (p.trip.status === 'completed') {
      await inspect({ vIdx: p.vIdx, dIdx: p.dIdx, tripId, type: 'post_trip', odo: p.trip.endOdo, createdAt: plusHours(p.trip.endAt, 0.3) });
    }
  }
  const brakeInspection = await inspect({
    vIdx: 13, dIdx: 3, type: 'pre_trip', odo: finalOdo[13], createdAt: at(2, 7, 40),
    problems: [{ key: 'brakes', note: 'Brake pedal soft and fluid leaking' }], notes: 'Vehicle must not be driven.',
  });

  // ---------- fuel logs, flags, expenses ----------
  for (const f of fuelOut) {
    const v = vehicles[f.vIdx];
    const fuelId = await ins('fuel_logs', {
      vehicle_id: vid[f.vIdx], driver_id: driverOfVehicle(f.vIdx), liters: f.liters, price_per_liter: f.price,
      total_cost: f.total, station: f.station, odometer: f.odo, fuel_date: f.at, km_since_last: f.kmSince,
      km_per_liter: f.kmpl, flagged: f.flags.length ? 1 : 0, created_by: U.fleet,
    });
    let first = true;
    for (const [code, reason] of f.flags) {
      const reviewed = code === 'liters_exceed_tank' && first;
      first = false;
      await ins('fuel_flags', {
        fuel_log_id: fuelId, reason_code: code, reason, status: reviewed ? 'reviewed' : 'open',
        reviewed_by: reviewed ? U.fleet : null, reviewed_at: reviewed ? plusHours(f.at, 20) : null,
      });
    }
    await ins('expenses', {
      department_id: deptId[v.dept], vehicle_id: vid[f.vIdx], category: 'fuel', amount: f.total,
      reference_type: 'fuel_log', reference_id: fuelId, description: `Fuel ${f.liters} L at ${f.station}`,
      expense_date: ymd(f.at), created_by: U.fleet,
    });
  }
  for (const v of vehicles) {
    await ins('expenses', {
      department_id: deptId[v.dept], vehicle_id: vid[v.idx], category: 'insurance', amount: 18000 + v.idx * 2000,
      description: 'Annual insurance premium (instalment)', expense_date: dayStr(90 + v.idx * 5), created_by: U.finance,
    });
  }

  // ---------- maintenance ----------
  async function makeWO(w) {
    const id = await ins('work_orders', { wo_no: tempNumber(), ...w });
    await pool.query('UPDATE work_orders SET wo_no = ? WHERE id = ?', [formatNumber('WO', id), id]);
    return id;
  }

  const completedWOs = [
    { v: 0, type: 'preventive', title: 'Oil and filter change (5,000 km service)', d: 40, labor: 900, parts: [['PRT-001', 1], ['PRT-002', 1], ['PRT-003', 1]], priority: 'normal' },
    { v: 2, type: 'corrective', title: 'Replace front brake pads', d: 33, labor: 1500, parts: [['PRT-005', 1]], priority: 'high' },
    { v: 5, type: 'preventive', title: 'Oil, oil filter and fuel filter change', d: 27, labor: 1100, parts: [['PRT-001', 1], ['PRT-002', 1], ['PRT-004', 1]], priority: 'normal' },
    { v: 8, type: 'corrective', title: 'Radiator hose and coolant replacement', d: 19, labor: 1800, parts: [['PRT-008', 2], ['PRT-007', 2]], priority: 'high' },
    { v: 11, type: 'preventive', title: 'Ambulance service: oil, oil filter, air filter', d: 12, labor: 1000, parts: [['PRT-001', 1], ['PRT-002', 1], ['PRT-003', 1]], priority: 'high' },
  ];
  for (const w of completedWOs) {
    const partsCost = w.parts.reduce((s, [no, q]) => s + part[no].cost * q, 0);
    const total = w.labor + partsCost;
    const woId = await makeWO({
      vehicle_id: vid[w.v], reported_by: U.mechanic, mechanic_id: U.mechanic, order_type: w.type, title: w.title,
      description: w.title, status: 'completed', priority: w.priority, odometer: finalOdo[w.v] - 800,
      labor_cost: w.labor, parts_cost: partsCost, total_cost: total, opened_at: at(w.d + 1, 9, 0), completed_at: at(w.d, 16, 0),
    });
    const [[woRow]] = await pool.query('SELECT wo_no FROM work_orders WHERE id = ?', [woId]);
    for (const [no, q] of w.parts) {
      await ins('work_order_parts', { work_order_id: woId, part_id: part[no].id, quantity: q, unit_cost: part[no].cost, created_at: at(w.d, 11, 0) });
      await adjustStock(pool, { partId: part[no].id, delta: -q, refType: 'work_order', refId: woId, note: woRow.wo_no, userId: U.mechanic });
    }
    await ins('expenses', {
      department_id: deptId[vehicles[w.v].dept], vehicle_id: vid[w.v], category: 'maintenance', amount: total,
      reference_type: 'work_order', reference_id: woId, description: w.title, expense_date: dayStr(w.d), created_by: U.mechanic,
    });
  }

  const extVendor = vendorIds['Rift Valley Auto Electric'];
  const extWO = await makeWO({
    vehicle_id: vid[6], reported_by: U.mechanic, mechanic_id: U.mechanic, order_type: 'corrective',
    title: 'Alternator repair at external garage', description: 'Alternator not charging; sent to specialist garage.',
    status: 'completed', priority: 'high', vendor_id: extVendor, is_external: 1, odometer: finalOdo[6] - 500,
    external_cost: 9800, total_cost: 9800, finance_status: 'approved', opened_at: at(12, 9, 0), completed_at: at(9, 15, 0),
  });
  await ins('vendor_quotes', { work_order_id: extWO, vendor_id: vendorIds['Lake Side Motors'], amount: 11200, details: 'Replace alternator and belt', created_at: at(11, 10, 0) });
  await ins('vendor_quotes', {
    work_order_id: extWO, vendor_id: extVendor, amount: 9800, details: 'Rebuild alternator, 3-month warranty', is_approved: 1,
    warranty_start: dayStr(9), warranty_end: dayStr(-25), created_at: at(11, 11, 0),
  });
  await ins('expenses', {
    department_id: deptId[vehicles[6].dept], vehicle_id: vid[6], category: 'maintenance', amount: 9800,
    reference_type: 'work_order', reference_id: extWO, description: 'Alternator repair (external)', expense_date: dayStr(9), created_by: U.finance,
  });

  const brakeWO = await makeWO({
    vehicle_id: vid[13], reported_by: driverUserIds[3], mechanic_id: U.mechanic, order_type: 'corrective',
    title: 'Critical inspection failure: brakes', description: 'Brake pedal soft and fluid leaking. Failed pre-trip inspection.',
    status: 'in_garage', priority: 'urgent', vendor_id: vendorIds['Hawassa Auto Garage'], is_external: 1, odometer: finalOdo[13],
    external_cost: 16200, total_cost: 16200, finance_status: 'pending', opened_at: at(2, 8, 0),
  });
  await ins('vendor_quotes', { work_order_id: brakeWO, vendor_id: vendorIds['Hawassa Auto Garage'], amount: 16200, details: 'Replace master cylinder and brake lines', is_approved: 1, created_at: at(1, 10, 0) });
  await ins('vendor_quotes', { work_order_id: brakeWO, vendor_id: vendorIds['Lake Side Motors'], amount: 18500, details: 'Brake system overhaul', created_at: at(1, 10, 30) });
  await ins('vendor_quotes', { work_order_id: brakeWO, vendor_id: vendorIds['Rift Valley Auto Electric'], amount: 21000, details: 'Brake system overhaul with ABS check', created_at: at(1, 11, 0) });

  const shockWO = await makeWO({
    vehicle_id: vid[12], reported_by: U.mechanic, mechanic_id: U.mechanic, order_type: 'corrective',
    title: 'Replace rear shock absorbers', description: 'Vehicle bounces badly on rough roads.', status: 'waiting_parts',
    priority: 'normal', odometer: finalOdo[12], opened_at: at(4, 9, 0),
  });
  void brakeInspection;

  // parts and purchase requests
  await ins('parts_requests', { work_order_id: shockWO, part_id: part['PRT-014'].id, quantity: 2, requested_by: U.mechanic, status: 'pending', note: 'Out of stock', created_at: at(3, 10, 0) });
  await ins('parts_requests', { work_order_id: brakeWO, part_id: part['PRT-006'].id, quantity: 2, requested_by: U.mechanic, status: 'approved', reviewed_by: U.store, created_at: at(1, 12, 0) });
  const issuedReq = await ins('parts_requests', { part_id: part['PRT-009'].id, quantity: 1, requested_by: U.mechanic, status: 'issued', reviewed_by: U.store, note: 'Workshop use', created_at: at(6, 9, 0) });
  await adjustStock(pool, { partId: part['PRT-009'].id, delta: -1, refType: 'parts_request', refId: issuedReq, note: `Request #${issuedReq}`, userId: U.store });

  await ins('purchase_requests', { part_id: part['PRT-014'].id, item_name: 'Shock absorber', quantity: 4, estimated_cost: 20800, requested_by: U.store, status: 'pending', created_at: at(2, 11, 0) });
  await ins('purchase_requests', { part_id: part['PRT-006'].id, item_name: 'Brake disc', quantity: 4, estimated_cost: 19200, requested_by: U.store, status: 'approved', reviewed_by: U.finance, created_at: at(5, 11, 0) });
  const bought = await ins('purchase_requests', { part_id: part['PRT-011'].id, item_name: 'Wiper blade pair', quantity: 10, estimated_cost: 7000, requested_by: U.store, status: 'purchased', reviewed_by: U.finance, created_at: at(14, 11, 0) });
  await ins('expenses', { category: 'parts', amount: 7000, reference_type: 'purchase_request', reference_id: bought, description: 'Purchase: Wiper blade pair x10', expense_date: dayStr(12), created_by: U.store });

  // service schedules
  const lastServiceOffsets = [2200, 3100, 5600, 1800, 4700, 2900, 4300, 3500, 2600, 6100, 1500, 3800, 4900];
  for (let i = 0; i < 13; i += 1) {
    await ins('maintenance_schedules', {
      vehicle_id: vid[i], service_name: 'Oil and filter change', interval_km: 5000, interval_days: 180,
      last_service_km: Math.max(finalOdo[i] - lastServiceOffsets[i], 0), last_service_date: dayStr(i === 9 ? 175 : 30 + i * 9),
    });
  }
  for (const i of [1, 4, 5]) {
    await ins('maintenance_schedules', {
      vehicle_id: vid[i], service_name: 'Major service (15,000 km)', interval_km: 15000, interval_days: 365,
      last_service_km: Math.max(finalOdo[i] - 9000 - i * 1200, 0), last_service_date: dayStr(120 + i * 10),
    });
  }

  // ---------- tires ----------
  const brands = ['Bridgestone', 'Michelin', 'Goodyear', 'Yokohama'];
  let tireNo = 1;
  const POS = ['front_left', 'front_right', 'rear_left', 'rear_right', 'spare'];
  async function addTire(opts) {
    const id = await ins('tires', {
      serial_number: `TR-LT-${String(tireNo).padStart(4, '0')}`, brand: brands[tireNo % 4], size: opts.size,
      purchase_date: dayStr(opts.age), cost: opts.cost, vehicle_id: opts.vIdx !== undefined ? vid[opts.vIdx] : null,
      position: opts.position || null, mounted_odometer: opts.mountOdo ?? null, km_traveled: opts.km || 0,
      last_rotation_km: opts.mountOdo ?? 0, tread_depth_mm: opts.tread, status: opts.status,
    });
    tireNo += 1;
    if (opts.status === 'mounted') {
      await ins('tire_history', {
        tire_id: id, vehicle_id: vid[opts.vIdx], position: opts.position, action: 'mount', odometer: opts.mountOdo,
        created_by: U.mechanic, created_at: at(opts.age > 200 ? 90 : 45, 10, 0),
      });
    }
  }
  const mounts = [[0, '265/65R17', 11200, 14000, 36000], [1, '265/60R18', 3000, 16000, 12000], [3, '195/65R15', 6000, 9500, 28000]];
  for (const [vIdx, size, back, cost, oldKm] of mounts) {
    for (let k = 0; k < (vIdx === 3 ? 5 : 4); k += 1) {
      await addTire({
        vIdx, size, position: POS[k], mountOdo: Math.max(finalOdo[vIdx] - back, 0), age: 120 + k * 5, cost,
        km: vIdx === 3 ? oldKm : 0, tread: vIdx === 3 && k === 0 ? 2.9 : 7.5, status: 'mounted',
      });
    }
  }
  for (let k = 0; k < 6; k += 1) await addTire({ size: '265/65R17', age: 20 + k, cost: 14000, tread: 9, status: 'in_stock' });
  for (let k = 0; k < 2; k += 1) await addTire({ size: '215/70R16', age: 700, cost: 9500, km: 46000, tread: 1.4, status: 'worn' });

  // ---------- batteries ----------
  const monthsAgo = (m, extraDays = 0) => {
    const d = new Date();
    d.setMonth(d.getMonth() - m);
    d.setDate(d.getDate() - extraDays);
    return ymd(d);
  };
  const batDefs = [
    [0, 8, 0, dayStr(-20)], [1, 38, 0, dayStr(-200)], [2, 35, 15, dayStr(-400)],
  ];
  let batNo = 1;
  for (const [vIdx, m, extra, warranty] of batDefs) {
    await ins('batteries', {
      serial_number: `BAT-NS70-${String(batNo).padStart(3, '0')}`, brand: pick(['Exide', 'Chloride', 'Bosch']),
      purchase_date: monthsAgo(m, extra), warranty_end: warranty, vehicle_id: vid[vIdx], installed_date: monthsAgo(m, extra),
      replace_after_months: 36, cost: 9500, status: 'installed',
    });
    batNo += 1;
  }
  for (let k = 0; k < 5; k += 1) {
    await ins('batteries', {
      serial_number: `BAT-NS70-${String(batNo).padStart(3, '0')}`, brand: pick(['Exide', 'Chloride', 'Bosch']),
      purchase_date: dayStr(30 + k * 10), warranty_end: dayStr(-(300 + k * 30)), replace_after_months: 36, cost: 9500, status: 'in_stock',
    });
    batNo += 1;
  }

  // ---------- incident, claim, fines ----------
  const incidentId = await ins('incidents', {
    vehicle_id: vid[5], driver_id: dr[5], incident_date: at(25, 15, 20), location: 'Hawassa-Shashemene road, near Lake Tilo junction',
    police_report_no: 'PR-HW-2026-0417', description: 'Minor collision with a bajaj at the junction. Rear bumper and tail light damaged. No injuries.',
    severity: 'moderate', reported_by: U.fleet, created_at: at(25, 16, 0),
  });
  const claimId = await ins('insurance_claims', {
    incident_id: incidentId, claim_no: tempNumber(), claim_amount: 85000, status: 'under_review',
    notes: 'Repair estimate attached by workshop.', created_by: U.finance, created_at: at(23, 10, 0),
  });
  await pool.query('UPDATE insurance_claims SET claim_no = ? WHERE id = ?', [formatNumber('CLM', claimId), claimId]);
  await ins('claim_history', { claim_id: claimId, status: 'submitted', note: 'Claim filed with insurer', changed_by: U.finance, created_at: at(23, 10, 0) });
  await ins('claim_history', { claim_id: claimId, status: 'under_review', note: 'Surveyor assigned', changed_by: U.finance, created_at: at(18, 14, 0) });

  const fines = [
    [0, 'Speeding 72 km/h in a 50 km/h zone', 1000, 'unpaid', 30],
    [1, 'Illegal parking', 500, 'paid', 22],
    [2, 'Failure to give way at junction', 1500, 'disputed', 15],
    [3, 'Expired road permit sticker', 800, 'unpaid', 6],
  ];
  for (const [vIdx, desc, amount, status, d] of fines) {
    const fineId = await ins('traffic_fines', {
      vehicle_id: vid[vIdx], driver_id: driverOfVehicle(vIdx), fine_date: at(d, 11, 30), location: 'Hawassa city',
      description: desc, amount, status, created_by: U.fleet,
    });
    if (status === 'paid') {
      await ins('expenses', {
        department_id: deptId[vehicles[vIdx].dept], vehicle_id: vid[vIdx], category: 'other', amount,
        reference_type: 'traffic_fine', reference_id: fineId, description: `Traffic fine #${fineId}`, expense_date: dayStr(d - 2), created_by: U.finance,
      });
    }
  }

  // ---------- budgets, quotas, vouchers ----------
  const budgets = { TRD: 2400000, IOT: 110000, AGR: 150000, CMHS: 200000, CBE: 90000, CNCS: 100000 };
  for (const [code, amount] of Object.entries(budgets)) {
    await ins('department_budgets', { department_id: deptId[code], fiscal_year: Y, amount });
  }
  const month = ymd(new Date()).slice(0, 7);
  const quotas = { TRD: 1500, IOT: 600, AGR: 500, CMHS: 800, CBE: 400, CNCS: 400 };
  for (const [code, liters] of Object.entries(quotas)) {
    await ins('fuel_quotas', { department_id: deptId[code], month, quota_liters: liters });
  }
  const code8 = () => `FV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const vouchers = [
    [0, 60, 'issued', -14, null, null], [1, 50, 'approved', -14, U.finance, null], [2, 40, 'redeemed', -4, U.finance, at(10, 12, 0)],
    [3, 30, 'rejected', -10, U.finance, null], [4, 80, 'expired', 3, U.finance, null],
  ];
  for (const [vIdx, liters, status, expiryOffset, approver, redeemed] of vouchers) {
    await ins('fuel_vouchers', {
      code: code8(), vehicle_id: vid[vIdx], department_id: deptId[vehicles[vIdx].dept], liters, estimated_cost: round2(liters * 98),
      status, expiry_date: dayStr(expiryOffset), issued_by: U.fleet, approved_by: approver, redeemed_at: redeemed, created_at: at(12, 10, 0),
    });
  }

  // ---------- leaves, shifts ----------
  await ins('driver_leaves', { driver_id: dr[8], leave_type: 'annual', start_date: dayStr(-10), end_date: dayStr(-14), reason: 'Family visit', status: 'approved', reviewed_by: U.fleet });
  await ins('driver_leaves', { driver_id: dr[6], leave_type: 'sick', start_date: dayStr(-20), end_date: dayStr(-22), reason: 'Medical treatment', status: 'pending' });
  await ins('driver_leaves', { driver_id: dr[3], leave_type: 'annual', start_date: dayStr(15), end_date: dayStr(14), reason: 'Personal matter', status: 'rejected', reviewed_by: U.fleet, review_note: 'Peak workload during exams' });
  for (let d = 1; d <= 6; d += 1) {
    for (let i = 0; i < 6; i += 1) {
      const end = pick(['16:00', '17:30', '18:30']);
      const { hours, overtime } = hoursOf('07:00', end);
      await ins('driver_shifts', { driver_id: dr[i], shift_date: dayStr(d), start_time: '07:00:00', end_time: `${end}:00`, hours_worked: hours, overtime_hours: overtime });
    }
  }

  // ---------- shuttle ----------
  const routeDefs = [
    ['Main Campus - Institute of Technology', 'Main Campus', 'Institute of Technology (IoT)', ['Main Gate', 'Library', 'Student Cafeteria', 'IoT Main Building']],
    ['Main Campus - Agriculture Campus', 'Main Campus', 'Agriculture Campus', ['Main Gate', 'Sports Field', 'Agriculture Campus Gate', 'Farm Office']],
    ['Main Campus - Referral Hospital', 'Main Campus', 'Referral Hospital', ['Main Gate', 'Lakeside Junction', 'Referral Hospital Entrance']],
    ['Campus Ring (All Campuses)', 'Main Campus', 'Main Campus', ['Main Campus', 'IoT', 'Referral Hospital', 'Agriculture Campus']],
  ];
  const routeIds = [];
  for (const [name, origin, destination, stops] of routeDefs) {
    routeIds.push(await ins('shuttle_routes', { name, origin, destination, stops: JSON.stringify(stops) }));
  }
  const WEEK = 'Mon,Tue,Wed,Thu,Fri';
  const schedules = [
    [0, ['06:45', '07:30', '12:30', '16:30', '17:30'], WEEK, 2, 2], [1, ['07:00', '12:45', '17:00'], WEEK, 6, 6],
    [2, ['07:15', '13:00', '16:45'], WEEK, 12, 0], [3, ['08:30', '15:00'], WEEK, 4, 4], [3, ['09:00'], 'Sat', 2, 2],
  ];
  for (const [r, times, days, vIdx, dIdx] of schedules) {
    for (const time of times) {
      await ins('shuttle_schedules', { route_id: routeIds[r], departure_time: `${time}:00`, days_of_week: days, vehicle_id: vid[vIdx], driver_id: dr[dIdx] });
    }
  }

  // ---------- feedback ----------
  const feedback = [
    [2, 5, 'driving', 'Very smooth and safe driving.', 'closed', 'Thank you for the kind words.', 20, 0],
    [2, 4, 'cleanliness', 'Bus was clean but a bit warm.', 'reviewed', null, 18, 0],
    [2, 5, 'other', 'Always on time. Great service.', 'closed', null, 16, 1],
    [4, 3, 'delay', 'Left 15 minutes late from the main gate.', 'reviewed', 'We are adjusting the departure plan.', 14, 3],
    [4, 4, 'driving', 'Good driver, calm on the road.', 'closed', null, 13, 3],
    [4, 2, 'cleanliness', 'Seats were dusty.', 'new', null, 3, 3],
    [6, 1, 'delay', 'Waited 40 minutes and no bus came.', 'new', null, 2, 2],
    [6, 2, 'safety', 'Driver was speeding on the lake road.', 'new', null, 1, 2],
    [6, 4, 'driving', 'Comfortable ride.', 'closed', null, 11, 0],
    [0, 5, 'driving', 'Professional driver.', 'closed', null, 9, null],
    [1, 4, 'cleanliness', 'Vehicle clean inside and out.', 'closed', null, 8, null],
    [3, 5, 'other', 'Quick and quiet.', 'closed', null, 7, null],
    [12, 3, 'safety', 'Seat belt on the back row is broken.', 'reviewed', 'Reported to the mechanic.', 6, null],
    [2, 4, 'driving', 'Careful driving in traffic.', 'closed', null, 5, 1],
    [4, 5, 'other', 'Helpful driver with luggage.', 'closed', null, 4, 3],
    [8, 4, 'driving', 'Safe trip to Dilla.', 'closed', null, 10, null],
    [9, 5, 'cleanliness', 'Excellent condition.', 'closed', null, 12, null],
    [10, 3, 'delay', 'Arrived 30 minutes after the agreed time.', 'reviewed', null, 15, null],
  ];
  for (const [vIdx, rating, category, comment, status, response, d, route] of feedback) {
    await ins('feedback', {
      vehicle_id: vid[vIdx], shuttle_route_id: route === null ? null : routeIds[route], driver_id: driverOfVehicle(vIdx),
      rating, category, comment, status, response, responded_by: response ? U.fleet : null, created_at: at(d, 13, 0),
    });
  }

  // ---------- geofence, announcements, contact ----------
  await ins('geofences', {
    name: 'Hawassa city zone', vehicle_id: null,
    polygon: JSON.stringify([[7.12, 38.43], [7.12, 38.56], [6.98, 38.56], [6.98, 38.43]]),
    allowed_start: '05:00:00', allowed_end: '21:00:00', created_by: U.fleet,
  });
  const announcements = [
    ['Shuttle timetable for the new semester', 'The campus shuttle timetable has been updated. Please check the Shuttle Timetable page for new departure times.', 'all', 20],
    ['Mandatory inspection before every trip', 'All drivers must complete the pre-trip inspection in the system before leaving the campus. A critical failure blocks the vehicle automatically.', 'drivers', 14],
    ['New fuel voucher procedure', 'Fuel vouchers are now issued by the Fleet Manager and approved by Finance. Departments can see their monthly fuel quota on the dashboard.', 'staff', 9],
    ['Holiday transport schedule', 'Limited shuttle service will run during the holidays. Emergency transport remains available 24 hours.', 'all', 3],
  ];
  for (const [title, body, audience, d] of announcements) {
    await ins('announcements', { title, body, audience, created_by: U.fleet, created_at: at(d, 9, 0) });
  }
  await ins('contact_messages', { name: 'Marta Solomon', email: 'marta@example.com', subject: 'Shuttle to the Referral Hospital', message: 'Is there a late evening shuttle to the Referral Hospital for night-shift staff?', created_at: at(2, 15, 0) });
  await ins('contact_messages', { name: 'Daniel Kebede', email: 'daniel@example.com', subject: 'Lost item on shuttle', message: 'I left a blue notebook on the morning bus from the Main Campus to IoT.', status: 'read', created_at: at(6, 10, 0) });

  // ---------- post-processing ----------
  for (const id of Object.values(deptId)) await checkBudget(pool, id);
  await runDailyChecks();
  await persistScores();

  const counts = {};
  for (const t of ['vehicles', 'drivers', 'trip_requests', 'trips', 'fuel_logs', 'fuel_flags', 'work_orders', 'spare_parts', 'tires', 'batteries', 'feedback', 'traffic_fines', 'incidents', 'alerts']) {
    const [[row]] = await pool.query(`SELECT COUNT(*) AS n FROM ${t}`);
    counts[t] = Number(row.n);
  }
  console.log('✅ Demo data created:', JSON.stringify(counts));
  console.log('   Everyone signs in with the password:', PASSWORD);
}

try {
  await main();
} catch (err) {
  console.error('❌ Demo seed failed:', err.message);
  console.error('   To start over run: npm run db:seed-demo -- --clean');
  process.exitCode = 1;
} finally {
  await pool.end();
}