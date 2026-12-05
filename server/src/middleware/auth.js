import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { isAllowed } from '../services/permissionService.js';

export const ROLES = {
  ADMIN: 'system_admin',
  FLEET_MANAGER: 'fleet_manager',
  DEPT_HEAD: 'department_head',
  DRIVER: 'driver',
  MECHANIC: 'mechanic',
  GATEKEEPER: 'gatekeeper',
  FINANCE: 'finance',
  STOREKEEPER: 'storekeeper',
};

export async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'errors.authRequired' });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const [rows] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.is_active, u.department_id, r.code AS role
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
      [payload.id]
    );
    if (!rows.length || !rows[0].is_active) {
      return res.status(401).json({ message: 'errors.accountDisabled' });
    }
    req.user = rows[0];
    next();
  } catch {
    return res.status(401).json({ message: 'errors.invalidToken' });
  }
}

export const authorize = (...roles) => async (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'errors.forbidden' });
  }
  if (req.user.role !== ROLES.ADMIN) {
    const allowed = await isAllowed(req.user.role, req.baseUrl, req.method);
    if (!allowed) return res.status(403).json({ message: 'errors.forbidden' });
  }
  next();
};