import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Siren, Truck, GitMerge, ClipboardList, Route, Eye } from 'lucide-react';
import { usePaged } from '../../hooks/usePaged.js';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDate, formatTime } from '../../utils/format.js';
import { localName } from '../../utils/helpers.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import FilterBar from '../../components/ui/FilterBar.jsx';
import ServerTable from '../../components/ui/ServerTable.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import DispatchModal from '../../components/trips/DispatchModal.jsx';

export default function TripDispatch() {
  const { t, i18n } = useTranslation();
  const [search] = useSearchParams();
  const paged = usePaged('/trip-requests', { initialParams: { status: 'pending_fleet_manager' }, pageSize: 10 });
  const stats = useFetch('/trip-requests/stats');
  const pool = useFetch('/trip-requests/pooling/suggestions');
  const [openId, setOpenId] = useState(search.get('request') ? Number(search.get('request')) : null);

  const refreshAll = () => {
    paged.reload();
    stats.reload(true);
    pool.reload(true);
  };

  const s = stats.data;
  const suggestions = pool.data?.data?.length || 0;
  const ctx = { t, lang: i18n.language };

  const columns = [
    {
      key: 'request_no',
      header: 'trip.col.request',
      render: (r) => (
        <div className="flex items-center gap-2">
          {r.priority === 'emergency' && <Siren className="h-4 w-4 shrink-0 text-red-600" />}
          <div>
            <Link to={`/trip-requests/${r.id}`} className="font-medium text-blue-700 hover:underline dark:text-blue-400">
              {r.request_no}
            </Link>
            <p className="text-xs text-slate-400">{formatDate(r.created_at)}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'destination',
      header: 'trip.col.destination',
      render: (r) => (
        <div className="max-w-xs">
          <p className="font-medium">{r.destination}</p>
          <p className="line-clamp-1 text-xs text-slate-400">{r.purpose}</p>
        </div>
      ),
    },
    {
      key: 'trip_date',
      header: 'trip.col.dates',
      render: (r) => (
        <div className="whitespace-nowrap">
          <p>
            {formatDate(r.trip_date)}
            {r.return_date !== r.trip_date && ` → ${formatDate(r.return_date)}`}
          </p>
          <p className="text-xs text-slate-400">{formatTime(r.departure_time)}</p>
        </div>
      ),
    },
    { key: 'passenger_count', header: 'trip.col.pax' },
    { key: 'requester_name', header: 'trip.col.requester', sub: (r, c) => localName(r, 'department_name', c.lang) },
    { key: 'priority', header: 'common.priority', type: 'status' },
    {
      key: 'actions',
      header: 'common.actions',
      render: (r) => (
        <div className="flex items-center gap-2">
          <button type="button" className="btn-primary !py-1.5" onClick={() => setOpenId(r.id)}>
            <Truck className="h-4 w-4" /> {t('trip.dispatch.button')}
          </button>
          <Link to={`/trip-requests/${r.id}`} title={t('common.view')} className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">
            <Eye className="h-4 w-4" />
          </Link>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title={t('menu.dispatch')} subtitle={t('trip.dispatchPage.subtitle')} />

      {(s?.emergency || 0) > 0 && (
        <div className="mb-6 flex items-center gap-3 rounded-xl bg-red-600 p-4 text-white shadow">
          <Siren className="h-6 w-6 shrink-0 animate-pulse" />
          <span className="font-semibold">{t('fdash.emergencyBanner', { count: s.emergency })}</span>
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard loading={stats.loading} title={t('trip.stat.pendingStaff')} value={s?.pendingForMe} icon={ClipboardList} color="amber" />
        <StatCard loading={stats.loading} title={t('trip.stat.active')} value={s?.activeToday} icon={Route} color="blue" />
        <StatCard loading={stats.loading} title={t('trip.stat.emergency')} value={s?.emergency} icon={Siren} color="red" />
      </div>

      {suggestions > 0 && (
        <Link
          to="/pooling"
          className="mb-6 flex items-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
        >
          <GitMerge className="h-5 w-5 shrink-0" />
          <span className="text-sm font-medium">{t('trip.dispatchPage.poolingHint', { count: suggestions })}</span>
        </Link>
      )}

      <FilterBar
        params={paged.params}
        onChange={paged.setFilter}
        onReset={paged.resetFilters}
        searchPlaceholder="trip.search"
        filters={[
          { key: 'priority', label: 'common.priority', options: ['normal', 'high', 'emergency'], prefix: 'status' },
          { key: 'from', label: 'common.from', type: 'date' },
          { key: 'to', label: 'common.to', type: 'date' },
        ]}
      />

      <ServerTable
        columns={columns}
        data={paged.data}
        loading={paged.loading}
        meta={paged.meta}
        onPage={paged.setPage}
        onLimit={paged.setLimit}
        ctx={ctx}
        empty={t('trip.dispatchPage.empty')}
      />

      <DispatchModal requestId={openId} open={!!openId} onClose={() => setOpenId(null)} onDone={refreshAll} />
    </>
  );
}