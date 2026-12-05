import fs from 'fs';
import { validationResult } from 'express-validator';

export function validate(req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();

  const files = [
    ...(req.file ? [req.file] : []),
    ...(Array.isArray(req.files) ? req.files : []),
  ];
  files.forEach((f) => fs.unlink(f.path, () => {}));

  return res.status(422).json({
    message: 'errors.validation',
    errors: errors.array().map((e) => ({ field: e.path, message: e.msg })),
  });
}