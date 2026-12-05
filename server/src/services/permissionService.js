import pool from '../config/db.js';

const A = 'system_admin';
const F = 'fleet_manager';
const D = 'department_head';
const R = 'driver';
const M = 'mechanic';
const G = 'gatekeeper';
const N = 'finance';
const S = 'storekeeper';

// Keys are the URL segment after /api. This is the intended access of each role (the default matrix).
export const MODULE_ACCESS = {
  vehicles: [A, F, M, N, R, G, S],
  documents: [A, F, N, M],
  drivers: [A, F, N, R],
  leaves: [A, F, R],
  'trip-requests': [A, F, D, R],
  trips: [A, F, R],
  gate: [A, F, G, R, D],
  fuel: [A, F, N, R],
  inspections: [A, F, M, R],
  maintenance: [A, F, M, N, R],
  parts: [A, F, M, S, N],
  'parts-requests': [A, F, M, S],
  'purchase-requests': [A, F, N, S, M],
  vendors: [A, F, M, N],
  vouchers: [A, F, N, R],
  'fuel-quotas': [A, F, N, D],
  tires: [A, F, M, S],
  batteries: [A, F, M, S],
  incidents: [A, F, N, R],
  claims: [A, F, N],
  fines: [A, F, N, R],
  budgets: [A, F, N, D],
  expenses: [A, F, N, D],
  'per-diem': [A, F, N, R],
  shifts: [A, F, N, R],
  scorecard: [A, F, R],
  feedback: [A, F, R],
  gps: [A, F],
  geofences: [A, F],
  alerts: [A, F],
  reports: [A, F, N, M, S],
  announcements: [A, F, D, R, M, G, N, S],
  contact: [A, F],
  dashboards: [A, F, D, R, M, G, N, S],
};

export const MODULES = Object.keys(MODULE_ACCESS);

const COLUMN_BY_METHOD = {
  GET: 'can_view',
  HEAD: 'can_view',
  POST: 'can_create',
  PUT: 'can_edit',
  PATCH: 'can_edit',
  DELETE: 'can_delete',
};

let cache = new Map();
let loadedAt = 0;

async function load() {
  const [rows] = await pool.query(
    `SELECT r.code AS role, p.module, p.can_view, p.can_create, p.can_edit, p.can_delete
     FROM role_permissions p JOIN roles r ON r.id = p.role_id`
  );
  cache = new Map(rows.map((r) => [`${r.role}|${r.module}`, r]));
  loadedAt = Date.now();
}

export function clearPermissionCache() {
  loadedAt = 0;
}

export function defaultFlags(role, module) {
  const on = MODULE_ACCESS[module]?.includes(role) ? 1 : 0;
  return { can_view: on, can_create: on, can_edit: on, can_delete: on };
}

// A saved row can only REMOVE access that the route would otherwise allow. No row means "use the route rules".
export async function isAllowed(role, baseUrl, method) {
  if (Date.now() - loadedAt > 15000) await load();
  const module = baseUrl.split('/').filter(Boolean)[1];
  const row = cache.get(`${role}|${module}`);
  if (!row) return true;
  return !!row[COLUMN_BY_METHOD[method] || 'can_view'];
}