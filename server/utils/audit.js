const db = require('../db');

module.exports = (userId, action, details = '') =>
  db.query('INSERT INTO audit_logs (user_id, action, details) VALUES (?,?,?)', [userId, action, details]);