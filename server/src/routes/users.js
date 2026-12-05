const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../../db');
const { auth, allow } = require('../../middleware/auth');
const audit = require('../../utils/audit');

const router = express.Router();
router.use(auth);

router.get('/', allow('fleet_manager'), async (req, res) => {
  const [rows] = await db.query('SELECT id,name,email,role,department,created_at FROM users ORDER BY id DESC');
  res.json(rows);
});

router.post('/', allow(), async (req, res) => {
  const { name, email, password, role, department } = req.body;
  if (!name || !email || !password) return res.status(400).json({ message: 'Name, email and password are required' });
  const hash = await bcrypt.hash(password, 10);
  const [r] = await db.query(
    'INSERT INTO users (name,email,password,role,department) VALUES (?,?,?,?,?)',
    [name, email, hash, role || 'staff', department || null]
  );
  await audit(req.user.id, 'Created user', email);
  res.status(201).json({ id: r.insertId });
});

router.delete('/:id', allow(), async (req, res) => {
  if (Number(req.params.id) === req.user.id) return res.status(400).json({ message: 'You cannot delete yourself' });
  await db.query('DELETE FROM users WHERE id=?', [req.params.id]);
  await audit(req.user.id, 'Deleted user', `#${req.params.id}`);
  res.json({ message: 'Deleted' });
});

module.exports = router;