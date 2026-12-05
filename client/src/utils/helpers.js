export function localName(item, field = 'name', lang = 'en') {
  if (!item) return '';
  const am = item[`${field}_am`];
  return lang.startsWith('am') && am ? am : item[field] ?? '';
}

export function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}