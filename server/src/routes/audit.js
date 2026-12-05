const express = require('express');
const db = require('../../db');
const { auth, allow } = require('../../middleware/auth');

const router = express.Router();
router.use(auth, allow()); // admin only

router.get('/', async (req, res) => {
  const [rows] = await db.query(
    `SELECT a.id, u.name, a.action, a.details, a.created_at
     FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 200`);
  res.json(rows);
});

module.exports = router;