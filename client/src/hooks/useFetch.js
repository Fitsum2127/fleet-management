import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/axios.js';

export function useFetch(url, { params, refreshMs = 0, enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState(null);
  const key = JSON.stringify(params || {});
  const seq = useRef(0);

  const load = useCallback(
    async (silent = false) => {
      if (!enabled) return;
      const id = ++seq.current;
      if (!silent) setLoading(true);
      try {
        const res = await api.get(url, { params });
        if (id === seq.current) {
          setData(res.data);
          setError(null);
        }
      } catch (err) {
        if (id === seq.current) setError(err);
      } finally {
        if (id === seq.current) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [url, key, enabled]
  );

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!refreshMs) return undefined;
    const id = setInterval(() => load(true), refreshMs);
    return () => clearInterval(id);
  }, [load, refreshMs]);

  return { data, loading, error, reload: load };
}