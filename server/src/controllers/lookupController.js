import pool from '../config/db.js';
import { asyncHandler } from '../utils/helpers.js';

export const getRoles = asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT id, code, name, name_am FROM roles ORDER BY id');
  res.json({ data: rows });
});

export const getDepartments = asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT id, code, name, name_am FROM departments ORDER BY name');
  res.json({ data: rows });
});