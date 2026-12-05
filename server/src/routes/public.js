const express = require('express');
const db = require('../../db');

const router = express.Router();

// Public: anyone can check the status of a trip number (no personal details returned)
router.get('/trip/:id', async (req, res) => {
  const [[t]] = await db.query(
    'SELECT id, destination, travel_date, status FROM trips WHERE id=?',
    [req.params.id]
  );
  if (!t) return res.status(404).json({ message: 'No trip found with that number' });
  res.json(t);
});

module.exports = router;