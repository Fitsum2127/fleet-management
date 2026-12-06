export function alertText(a, t) {
  const p = { ...(a.params || {}) };
  if (p.doc) p.doc = t(`docType.${p.doc}`, { defaultValue: p.doc });
  return {
    title: t(a.title, { ...p, defaultValue: a.title }),
    message: a.message ? t(a.message, { ...p, defaultValue: a.message }) : '',
  };
}