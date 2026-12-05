import crypto from 'crypto';

export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function generatePassword() {
  return crypto.randomBytes(5).toString('hex') + 'Aa!';
}