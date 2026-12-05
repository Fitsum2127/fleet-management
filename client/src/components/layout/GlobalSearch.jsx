import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Search, Truck } from 'lucide-react';
import api from '../../api/axios.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { menuItems } from '../../config/registry.js';

export default function GlobalSearch() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [vehicles, setVehicles] = useState([]);
  const ref = useRef(null);

  const allowed = useMemo(() => menuItems.filter((i) => !i.roles || i.roles.includes(user.role)), [user.role]);
  const canVehicles = allowed.some((i) => i.path === '/vehicles');

  const pages = useMemo(
    () => allowed.map((i) => ({ kind: 'page', label: t(`menu.${i.key}`, { defaultValue: i.key }), path: i.path, icon: i.icon })),
    [allowed, t]
  );

  const query = q.trim().toLowerCase();
  const pageMatches = query ? pages.filter((p) => p.label.toLowerCase().includes(query)).slice(0, 6) : [];
  const results = [
    ...pageMatches,
    ...vehicles.map((v) => ({
      kind: 'vehicle', label: `${v.plate_number} - ${v.make} ${v.model}`, path: `/vehicles/${v.id}`, icon: Truck,
    })),
  ];

  useEffect(() => {
    if (!canVehicles || query.length < 2) {
      setVehicles([]);
      return undefined;
    }
    const id = setTimeout(() => {
      api
        .get('/vehicles', { params: { q: q.trim(), limit: 5 } })
        .then((r) => setVehicles(r.data.data || []))
        .catch(() => setVehicles([]));
    }, 350);
    return () => clearTimeout(id);
  }, [q, query, canVehicles]);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const go = (path) => {
    setOpen(false);
    setQ('');
    setVehicles([]);
    navigate(path);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && results.length) go(results[0].path);
    if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div className="relative hidden w-full max-w-sm md:block" ref={ref}>
      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-white/60" />
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={t('common.searchEverything')}
        className="w-full rounded-lg border border-white/20 bg-white/10 py-2 pl-9 pr-3 text-sm text-white placeholder-white/60 focus:border-white/50 focus:outline-none"
      />
      {open && query && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-800 shadow-xl dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
          {results.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">{t('common.noResults')}</p>
          ) : (
            results.map((r) => {
              const Icon = r.icon;
              return (
                <button
                  key={`${r.kind}-${r.path}`}
                  type="button"
                  onClick={() => go(r.path)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  {Icon && <Icon className="h-4 w-4 text-slate-400" />}
                  <span className="flex-1 truncate">{r.label}</span>
                  <span className="text-[11px] uppercase text-slate-400">
                    {r.kind === 'page' ? t('common.pages') : t('common.vehicles')}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}