const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../../db');
const audit = require('../../utils/audit');

const router = express.Router();

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const [rows] = await db.query('SELECT * FROM users WHERE email=?', [email || '']);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password || '', u.password))) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }
  const user = { id: u.id, name: u.name, email: u.email, role: u.role, department: u.department };
  const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '8h' });
  await audit(u.id, 'Login', u.email);
  res.json({ token, user });
});

module.exports = router;