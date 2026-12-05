import crypto from 'crypto';

export const tempNumber = () => `TMP-${crypto.randomBytes(8).toString('hex')}`;

export const formatNumber = (prefix, id) =>
  `${prefix}-${new Date().getFullYear()}-${String(id).padStart(5, '0')}`;