import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../api/axios.js';
import StatCard from './StatCard.jsx';

// items: [{ label, icon, color, value: (data) => any, to? }]
export default function StatsRow({ endpoint, items, params, refreshKey = 0 }) {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api
      .get(endpoint, { params })
      .then((r) => alive && setData(r.data))
      .catch(() => alive && setData(null))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, refreshKey]);

  return (
    <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((it) => {
        let value = '—';
        if (data) {
          try {
            const v = it.value(data);
            value = v === undefined || v === null ? '—' : v;
          } catch {
            value = '—';
          }
        }
        const card = (
          <StatCard
            loading={loading}
            title={t(it.label, { defaultValue: it.label })}
            value={value}
            icon={it.icon}
            color={it.color || 'blue'}
          />
        );
        return it.to ? (
          <Link key={it.label} to={it.to}>
            {card}
          </Link>
        ) : (
          <div key={it.label}>{card}</div>
        );
      })}
    </div>
  );
}