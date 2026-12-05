import multer from 'multer';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { httpError } from '../utils/helpers.js';

const ALLOWED = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];

export function upload(folder, { maxMb = 5 } = {}) {
  const dir = path.join(process.cwd(), 'uploads', folder);
  fs.mkdirSync(dir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, dir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  });

  return multer({
    storage,
    limits: { fileSize: maxMb * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (!ALLOWED.includes(ext)) return cb(httpError(400, 'errors.fileType'));
      cb(null, true);
    },
  });
}

export const publicPath = (folder, file) => (file ? `/uploads/${folder}/${file.filename}` : null);

export function removeFile(relPath) {
  if (!relPath) return;
  const full = path.join(process.cwd(), relPath.replace(/^\//, ''));
  fs.unlink(full, () => {});
}