import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';

export function usePaged(endpoint, { initialParams = {}, pageSize = 10 } = {}) {
  const { t } = useTranslation();
  const toast = useToast();
  const tRef = useRef(t);
  tRef.current = t;
  const initialRef = useRef(initialParams);

  const [params, setParams] = useState(initialParams);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(pageSize);
  const [data, setData] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: pageSize, pages: 1 });
  const [extra, setExtra] = useState({});
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true);
    try {
      const clean = {};
      Object.entries(params).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) clean[k] = v;
      });
      const { data: res } = await api.get(endpoint, { params: { ...clean, page, limit } });
      if (id !== seq.current) return;
      const { data: rows, meta: m, ...rest } = res;
      setData(rows || []);
      setMeta(m || { total: (rows || []).length, page: 1, limit, pages: 1 });
      setExtra(rest);
    } catch (err) {
      if (id !== seq.current) return;
      setData([]);
      toast.error(getErrorMessage(err, tRef.current));
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [endpoint, params, page, limit, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const setFilter = useCallback((patch) => {
    setParams((p) => ({ ...p, ...patch }));
    setPage(1);
  }, []);

  const resetFilters = useCallback(() => {
    setParams({ ...initialRef.current });
    setPage(1);
  }, []);

  const changeLimit = useCallback((n) => {
    setLimit(n);
    setPage(1);
  }, []);

  return { data, meta, extra, loading, params, page, setPage, limit, setLimit: changeLimit, setFilter, resetFilters, reload: load };
}