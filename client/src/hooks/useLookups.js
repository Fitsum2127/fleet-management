import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../api/axios.js';
import { LOOKUPS } from '../config/lookups.js';

export function useLookups(names = []) {
  const { t, i18n } = useTranslation();
  const [raw, setRaw] = useState({});
  const [loading, setLoading] = useState(names.length > 0);
  const key = names.join(',');

  useEffect(() => {
    let alive = true;
    if (!names.length) {
      setLoading(false);
      return undefined;
    }
    Promise.all(
      names.map(async (name) => {
        const def = LOOKUPS[name];
        if (!def) return [name, []];
        try {
          const { data } = await api.get(def.url, { params: def.params });
          return [name, data.data || []];
        } catch {
          return [name, []];
        }
      })
    ).then((entries) => {
      if (alive) {
        setRaw(Object.fromEntries(entries));
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const options = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(raw).map(([name, rows]) => [
          name,
          rows.map((r) => ({ value: String(r.id), label: LOOKUPS[name].label(r, { t, lang: i18n.language }), row: r })),
        ])
      ),
    [raw, t, i18n.language]
  );

  return { options, raw, loading };
}