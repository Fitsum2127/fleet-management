import pool from '../config/db.js';
import { asyncHandler, httpError } from '../utils/helpers.js';
import { getPaging, paged, whereClause } from '../utils/query.js';
import { publicPath, removeFile } from '../middleware/upload.js';

const BASE = `
  SELECT vd.*, v.plate_number, v.make, v.model,
         DATEDIFF(vd.expiry_date, CURDATE()) AS days_left
  FROM vehicle_documents vd
  JOIN vehicles v ON v.id = vd.vehicle_id`;

function expiryStatus(daysLeft) {
  if (daysLeft === null || daysLeft === undefined) return 'no_expiry';
  if (daysLeft < 0) return 'expired';
  if (daysLeft <= 7) return 'critical';
  if (daysLeft <= 30) return 'expiring';
  return 'valid';
}

const decorate = (d) => ({ ...d, expiry_status: expiryStatus(d.days_left) });

export const listDocuments = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPaging(req);
  const { q, vehicle_id, doc_type, status } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(v.plate_number LIKE ? OR vd.doc_number LIKE ? OR vd.file_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (vehicle_id) { where.push('vd.vehicle_id = ?'); params.push(vehicle_id); }
  if (doc_type) { where.push('vd.doc_type = ?'); params.push(doc_type); }
  if (status === 'expired') where.push('vd.expiry_date < CURDATE()');
  if (status === 'expiring') {
    where.push('vd.expiry_date >= CURDATE() AND vd.expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)');
  }
  if (status === 'valid') {
    where.push('(vd.expiry_date IS NULL OR vd.expiry_date > DATE_ADD(CURDATE(), INTERVAL 30 DAY))');
  }

  const w = whereClause(where);
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM vehicle_documents vd JOIN vehicles v ON v.id = vd.vehicle_id ${w}`,
    params
  );
  const [rows] = await pool.query(
    `${BASE} ${w} ORDER BY vd.expiry_date IS NULL, vd.expiry_date ASC, vd.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json(paged(rows.map(decorate), Number(total), { page, limit }));
});

export const getDocument = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(`${BASE} WHERE vd.id = ?`, [req.params.id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');
  res.json({ document: decorate(rows[0]) });
});

export const createDocument = asyncHandler(async (req, res) => {
  if (!req.file) throw httpError(400, 'errors.fileRequired');
  const b = req.body;
  const filePath = publicPath('documents', req.file);

  try {
    const [result] = await pool.query(
      `INSERT INTO vehicle_documents
         (vehicle_id, doc_type, doc_number, issue_date, expiry_date, file_path, file_name, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.vehicle_id, b.doc_type, b.doc_number || null, b.issue_date || null,
        b.expiry_date || null, filePath, req.file.originalname, req.user.id,
      ]
    );
    res.locals.audit = {
      action: 'CREATE', entity: 'vehicle_document', entityId: result.insertId,
      newValues: { vehicle_id: b.vehicle_id, doc_type: b.doc_type, doc_number: b.doc_number, expiry_date: b.expiry_date },
    };
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    removeFile(filePath);
    throw err;
  }
});

export const updateDocument = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM vehicle_documents WHERE id = ?', [id]);
  if (!rows.length) {
    if (req.file) removeFile(publicPath('documents', req.file));
    throw httpError(404, 'errors.notFound');
  }
  const old = rows[0];
  const b = req.body;
  const newPath = req.file ? publicPath('documents', req.file) : old.file_path;

  try {
    await pool.query(
      `UPDATE vehicle_documents
       SET doc_type = ?, doc_number = ?, issue_date = ?, expiry_date = ?, file_path = ?, file_name = ?
       WHERE id = ?`,
      [
        b.doc_type, b.doc_number || null, b.issue_date || null, b.expiry_date || null,
        newPath, req.file ? req.file.originalname : old.file_name, id,
      ]
    );
  } catch (err) {
    if (req.file) removeFile(newPath);
    throw err;
  }
  if (req.file) removeFile(old.file_path);

  res.locals.audit = {
    action: 'UPDATE', entity: 'vehicle_document', entityId: id,
    oldValues: { doc_type: old.doc_type, doc_number: old.doc_number, expiry_date: old.expiry_date },
    newValues: { doc_type: b.doc_type, doc_number: b.doc_number || null, expiry_date: b.expiry_date || null },
  };
  res.json({ message: 'ok' });
});

export const deleteDocument = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM vehicle_documents WHERE id = ?', [id]);
  if (!rows.length) throw httpError(404, 'errors.notFound');

  await pool.query('DELETE FROM vehicle_documents WHERE id = ?', [id]);
  removeFile(rows[0].file_path);

  res.locals.audit = {
    action: 'DELETE', entity: 'vehicle_document', entityId: id,
    oldValues: { vehicle_id: rows[0].vehicle_id, doc_type: rows[0].doc_type, doc_number: rows[0].doc_number },
  };
  res.json({ message: 'ok' });
});