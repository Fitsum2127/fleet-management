const pad = (n) => String(n).padStart(2, '0');

export function parseDate(v) {
  if (!v) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  const s = String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(v) {
  const d = parseDate(v);
  return d ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
}

export function formatDateTime(v) {
  const d = parseDate(v);
  return d
    ? d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—';
}

export const formatTime = (v) => (v ? String(v).slice(0, 5) : '—');

export const money = (v) =>
  `ETB ${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const num = (v, digits = 2) => Number(v).toLocaleString('en-US', { maximumFractionDigits: digits });

export function toInputDate(v) {
  const d = parseDate(v);
  return d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : '';
}

export function toInputDateTime(v) {
  const d = parseDate(v);
  return d ? `${toInputDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}` : '';
}

export const todayInput = () => toInputDate(new Date());
export const nowInput = () => toInputDateTime(new Date());

export const humanize = (s) => {
  const text = String(s || '').replace(/[_-]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
};