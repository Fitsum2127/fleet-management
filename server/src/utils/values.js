export const flag = (v, fallback = 0) => {
  if (v === undefined || v === null || v === '') return fallback;
  return v === true || v === 'true' || v === 1 || v === '1' ? 1 : 0;
};

export const num = (v, fallback = 0) => {
  if (v === undefined || v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isNaN(n) ? fallback : n;
};

export const round2 = (n) => Math.round(n * 100) / 100;