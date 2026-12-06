import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { GitMerge, Check, EyeOff, Eye, Users } from 'lucide-react';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDate, money, num } from '../../utils/format.js';
import { localName } from '../../utils/helpers.js';
import ActionButton from '../ui/ActionButton.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import Skeleton from '../ui/Skeleton.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import ErrorCard from '../ui/ErrorCard.jsx';

const KEY = 'pool-ignored';

const readIgnored = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
};

const keyOf = (s) => s.requests.map((r) => r.id).sort((a, b) => a - b).join('-');

export default function PoolingSuggestions({ onChanged }) {
  const { t, i18n } = useTranslation();
  const { data, loading, error, reload } = useFetch('/trip-requests/pooling/suggestions');
  const [ignored, setIgnored] = useState(readIgnored);
  const [showIgnored, setShowIgnored] = useState(false);

  const saveIgnored = (list) => {
    setIgnored(list);
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      /* ignore */
    }
  };

  if (error && !data) return <ErrorCard onRetry={() => reload()} />;
  if (loading) return <Skeleton className="h-48 w-full" />;

  const list = data?.data || [];
  const hidden = list.filter((s) => ignored.includes(keyOf(s))).length;
  const visible = list.filter((s) => showIgnored || !ignored.includes(keyOf(s)));

  return (
    <div className="space-y-4">
      {hidden > 0 && (
        <button type="button" className="btn-secondary" onClick={() => setShowIgnored((v) => !v)}>
          {showIgnored ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          {showIgnored ? t('pool.hideIgnored') : t('pool.showIgnored', { count: hidden })}
        </button>
      )}

      {visible.length === 0 && <EmptyState icon={GitMerge} title={t('pool.empty')} text={t('pool.emptyHint')} />}

      {visible.map((s) => {
        const key = keyOf(s);
        const isIgnored = ignored.includes(key);
        return (
          <div key={key} className={`card p-5 ${isIgnored ? 'opacity-60' : ''}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-lg font-semibold">
                  <GitMerge className="h-5 w-5 text-primary dark:text-blue-400" />
                  {t('pool.destination', { destination: s.destination })}
                </h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {t('pool.overlap', { from: formatDate(s.overlap_start), to: formatDate(s.overlap_end) })}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-400">{t('pool.saving')}</p>
                <p className="text-2xl font-bold text-emerald-600">{s.estimated_saving === null ? '—' : money(s.estimated_saving)}</p>
                {s.estimated_saving === null && <p className="text-xs text-slate-400">{t('pool.noKm')}</p>}
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {s.requests.map((r) => (
                <Link
                  key={r.id}
                  to={`/trip-requests/${r.id}`}
                  className="rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-blue-700 dark:text-blue-400">{r.request_no}</span>
                    <StatusBadge status={r.priority} />
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{r.requester_name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {localName(r, 'department_name', i18n.language)} · {formatDate(r.trip_date)} → {formatDate(r.return_date)}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                    <Users className="h-3.5 w-3.5" /> {t('pool.passengers', { count: r.passenger_count })}
                  </p>
                </Link>
              ))}
            </div>

            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              {t('pool.total', { count: s.total_passengers })}
              {s.estimated_km ? ` · ${t('pool.km', { km: num(s.estimated_km, 0) })}` : ''}
            </p>
            <p className="mt-1 text-xs text-slate-400">{t('pool.note')}</p>

            <div className="mt-4 flex flex-wrap gap-2">
              <ActionButton
                row={s}
                onDone={() => {
                  reload(true);
                  if (onChanged) onChanged();
                }}
                action={{
                  key: 'accept',
                  label: 'pool.accept',
                  icon: Check,
                  variant: 'primary',
                  confirm: (row) => ({
                    title: 'pool.acceptTitle',
                    message: 'pool.acceptMsg',
                    params: { a: row.requests[0].request_no, b: row.requests[1].request_no },
                  }),
                  request: (row) => ({
                    method: 'post',
                    url: '/trip-requests/pooling/accept',
                    data: { request_ids: row.requests.map((r) => r.id) },
                  }),
                  success: 'pool.accepted',
                }}
              />
              <button
                type="button"
                className="btn-secondary"
                onClick={() => saveIgnored(isIgnored ? ignored.filter((k) => k !== key) : [...ignored, key])}
              >
                {isIgnored ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                {isIgnored ? t('pool.restore') : t('pool.ignore')}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}