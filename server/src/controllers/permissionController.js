import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { withTransaction } from '../utils/db.js';
import { flag } from '../utils/values.js';
import { MODULES, defaultFlags, clearPermissionCache } from '../services/permissionService.js';

const bool = (flags) => ({
  can_view: !!flags.can_view, can_create: !!flags.can_create, can_edit: !!flags.can_edit, can_delete: !!flags.can_delete,
});

export const getMatrix = asyncHandler(async (req, res) => {
  const [roles] = await pool.query(
    `SELECT r.id, r.code, r.name, r.name_am,
            (SELECT COUNT(*) FROM users u WHERE u.role_id = r.id) AS user_count
     FROM roles r ORDER BY r.id`
  );
  const [rows] = await pool.query('SELECT role_id, module, can_view, can_create, can_edit, can_delete FROM role_permissions');
  const custom = new Map(rows.map((r) => [`${r.role_id}|${r.module}`, r]));

  const matrix = {};
  for (const role of roles) {
    matrix[role.code] = {};
    for (const module of MODULES) {
      const row = custom.get(`${role.id}|${module}`);
      matrix[role.code][module] = { ...bool(row || defaultFlags(role.code, module)), customized: !!row };
    }
  }
  res.json({
    roles: roles.map((r) => ({ ...r, user_count: Number(r.user_count), locked: r.code === 'system_admin' })),
    modules: MODULES,
    matrix,
  });
});

export const saveRole = asyncHandler(async (req, res) => {
  const roleId = Number(req.params.roleId);
  const [roles] = await pool.query('SELECT id, code FROM roles WHERE id = ?', [roleId]);
  if (!roles.length) throw httpError(404, 'errors.notFound');
  if (roles[0].code === 'system_admin') throw httpError(400, 'errors.adminLocked');

  const list = req.body.permissions;
  await withTransaction(async (conn) => {
    for (const p of list) {
      await conn.query(
        `INSERT INTO role_permissions (role_id, module, can_view, can_create, can_edit, can_delete)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE can_view = VALUES(can_view), can_create = VALUES(can_create),
                                 can_edit = VALUES(can_edit), can_delete = VALUES(can_delete)`,
        [roleId, p.module, flag(p.can_view), flag(p.can_create), flag(p.can_edit), flag(p.can_delete)]
      );
    }
  });
  clearPermissionCache();

  res.locals.audit = {
    action: 'UPDATE', entity: 'role_permissions', entityId: roleId,
    newValues: { role: roles[0].code, modules_saved: list.length },
  };
  res.json({ saved: list.length });
});

export const resetRole = asyncHandler(async (req, res) => {
  const roleId = Number(req.params.roleId);
  const [roles] = await pool.query('SELECT id, code FROM roles WHERE id = ?', [roleId]);
  if (!roles.length) throw httpError(404, 'errors.notFound');
  if (roles[0].code === 'system_admin') throw httpError(400, 'errors.adminLocked');

  const [r] = await pool.query('DELETE FROM role_permissions WHERE role_id = ?', [roleId]);
  clearPermissionCache();

  res.locals.audit = { action: 'UPDATE', entity: 'role_permissions', entityId: roleId, newValues: { role: roles[0].code, reset: r.affectedRows } };
  res.json({ reset: r.affectedRows });
});