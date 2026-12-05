const express = require('express');
const db = require('../db');
const { auth, allow } = require('../middleware/auth');
const audit = require('../utils/audit');

// Builds list / create / update / delete routes for one table
module.exports = function crud({ table, fields, writeRoles, listSql, beforeInsert, afterInsert }) {
  const router = express.Router();
  router.use(auth);

  router.get('/', async (req, res) => {
    const [rows] = await db.query(listSql || `SELECT * FROM ${table} ORDER BY id DESC`);
    res.json(rows);
  });

  router.post('/', allow(...writeRoles), async (req, res) => {
    let data = { ...req.body };
    if (beforeInsert) data = await beforeInsert(data, req);
    const cols = fields.filter((f) => data[f] !== undefined && data[f] !== '');
    const [result] = await db.query(
      `INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
      cols.map((c) => data[c])
    );
    if (afterInsert) await afterInsert(data, result.insertId);
    await audit(req.user.id, `Created in ${table}`, `Record #${result.insertId}`);
    res.status(201).json({ id: result.insertId });
  });

  router.put('/:id', allow(...writeRoles), async (req, res) => {
    const cols = fields.filter((f) => req.body[f] !== undefined);
    if (!cols.length) return res.status(400).json({ message: 'Nothing to update' });
    await db.query(
      `UPDATE ${table} SET ${cols.map((c) => `${c}=?`).join(',')} WHERE id=?`,
      [...cols.map((c) => req.body[c]), req.params.id]
    );
    await audit(req.user.id, `Updated ${table}`, `Record #${req.params.id}`);
    res.json({ message: 'Updated' });
  });

  router.delete('/:id', allow('fleet_manager'), async (req, res) => {
    await db.query(`DELETE FROM ${table} WHERE id=?`, [req.params.id]);
    await audit(req.user.id, `Deleted from ${table}`, `Record #${req.params.id}`);
    res.json({ message: 'Deleted' });
  });

  return router;
};