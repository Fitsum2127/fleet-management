export function normalizeOptions(field, lookups, t) {
  if (field.lookup) return lookups?.[field.lookup] || [];
  return (field.options || []).map((o) => {
    if (o !== null && typeof o === 'object') {
      return { value: String(o.value), label: t(o.label, { defaultValue: o.label }) };
    }
    const label = field.prefix
      ? t(`${field.prefix}.${o}`, { defaultValue: String(o) })
      : t(String(o), { defaultValue: String(o) });
    return { value: String(o), label };
  });
}

export function can(rule, user, row) {
  if (rule === undefined || rule === null) return false;
  if (typeof rule === 'boolean') return rule;
  if (Array.isArray(rule)) return rule.includes(user.role);
  return !!rule(user, row);
}