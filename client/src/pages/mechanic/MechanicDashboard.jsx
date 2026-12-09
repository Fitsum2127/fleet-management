import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Wrench, Clock, Package, CalendarClock, Plus, History, CircleDot, BatteryCharging, Truck, PackageSearch,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import ChartCard from '../../components/ui/ChartCard.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';
import StatusBarChart from '../../components/charts/StatusBarChart.jsx';

const COLORS = { reported: '#F59E0B', in_garage: '#3B82F6', waiting_parts: '#8B5CF6', completed: '#059669' };

const TONES = {
  blue: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  purple: 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
};

const TILES = [
  { to: '/maintenance/new', icon: Plus, label: 'maint.add', tone: 'blue' },
  { to: '/part-requests', icon: PackageSearch, label: 'menu.partRequests', tone: 'amber' },
  { to: '/maintenance-schedules', icon: CalendarClock, label: 'menu.maintenanceSchedules', tone: 'purple' },
  { to: '/repair-history', icon: History, label: 'menu.repairHistory', tone: 'green' },
  { to: '/tires', icon: CircleDot, label: 'menu.tires', tone: 'blue' },
  { to: '/batteries', icon: BatteryCharging, label: 'menu.batteries', tone: 'green' },
];

function serviceText(s, t) {
  const out = [];
  if (s.km_remaining !== null && s.km_remaining !== undefined) {
    out.push(s.km_remaining < 0 ? t('mdash.kmOver', { km: num(-s.km_remaining, 0) }) : t('mdash.kmLeft', { km: num(s.km_remaining, 0) }));
  }
  if (s.days_remaining !== null && s.days_remaining !== undefined) {
    out.push(s.days_remaining < 0 ? t('mdash.daysOver', { days: -s.days_remaining }) : t('mdash.daysLeft', { days: s.days_remaining }));
  }
  return out.join(' · ');
}

export default function MechanicDashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data: d, loading, error, reload } = useFetch('/dashboards/mechanic', { refreshMs: 60000 });

  if (error && !d) return <ErrorCard onRetry={() => reload()} />;

  const cards = [
    { to: '/maintenance', title: 'mdash.stat.open', value: d?.openOrders, icon: Wrench, color: 'amber' },
    { to: '/maintenance', title: 'mdash.stat.waiting', value: d?.orders?.waiting_parts, icon: Clock, color: 'blue' },
    { to: '/inventory', title: 'mdash.stat.lowStock', value: d?.lowStockCount, icon: Package, color: 'red' },
    { to: '/maintenance-schedules', title: 'mdash.stat.overdue', value: d?.serviceOverdue, icon: CalendarClock, color: 'red' },
  ];

  return (
    <>
      <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.welcome', { name: user.full_name })} />

      {(d?.myOpenPartRequests || 0) > 0 && (
        <Link
          to="/part-requests"
          className="mb-6 flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm font-medium text-blue-800 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200"
        >
          <PackageSearch className="h-5 w-5 shrink-0" />
          {t('mdash.myRequests', { count: d.myOpenPartRequests })}
        </Link>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.title} to={c.to}>
            <StatCard loading={loading} title={t(c.title)} value={c.value} icon={c.icon} color={c.color} />
          </Link>
        ))}
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">{t('mdash.quick')}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {TILES.map(({ to, icon: Icon, label, tone }) => (
          <Link key={to} to={to} className="card flex flex-col items-center gap-2 p-4 text-center transition hover:shadow-md">
            <span className={`flex h-12 w-12 items-center justify-center rounded-xl ${TONES[tone]}`}>
              <Icon className="h-6 w-6" />
            </span>
            <span className="text-sm font-medium">{t(label)}</span>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <ChartCard title={t('mdash.queueTitle')} className="xl:col-span-2">
          {loading ? (
            <Skeleton className="h-48 w-full" />
          ) : (d?.openList || []).length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">{t('mdash.noQueue')}</p>
          ) : (
            <>
              <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {d.openList.map((w) => (
                  <li key={w.id}>
                    <Link to={`/maintenance/${w.id}`} className="flex items-center justify-between gap-3 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-700/40">
                      <span className="min-w-0">
                        <span className="block font-medium">
                          {w.wo_no} · {w.plate_number}
                        </span>
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{w.title}</span>
                      </span>
                      <span className="flex shrink-0 flex-wrap justify-end gap-1">
                        <StatusBadge status={w.priority} />
                        <StatusBadge status={w.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link to="/maintenance" className="mt-3 inline-block text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
                {t('dashboard.viewAll')} →
              </Link>
            </>
          )}
        </ChartCard>

        <ChartCard title={t('mdash.statusTitle')}>
          {loading ? <Skeleton className="h-64 w-full" /> : <StatusBarChart counts={d?.orders} colors={COLORS} />}
        </ChartCard>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <ChartCard title={t('mdash.underTitle')}>
          {loading ? (
            <Skeleton className="h-32 w-full" />
          ) : (d?.vehiclesUnderMaintenance || []).length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{t('mdash.noUnder')}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {d.vehiclesUnderMaintenance.map((v) => (
                <li key={v.id}>
                  <Link to={`/vehicles/${v.id}`} className="flex items-center gap-3 py-3 text-sm hover:underline">
                    <Truck className="h-4 w-4 text-amber-500" />
                    <span className="font-medium">{v.plate_number}</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {v.make} {v.model}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>

        <ChartCard title={t('mdash.lowTitle')}>
          {loading ? (
            <Skeleton className="h-32 w-full" />
          ) : (d?.lowStock || []).length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{t('mdash.noLow')}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {d.lowStock.map((p) => (
                <li key={p.id}>
                  <Link to={`/inventory/${p.id}`} className="flex items-center justify-between gap-3 py-3 text-sm hover:underline">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{p.name}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">{p.part_no}</span>
                    </span>
                    <span className={`shrink-0 text-xs font-semibold ${Number(p.quantity) === 0 ? 'text-red-600' : 'text-amber-600'}`}>
                      {t('mdash.left', { quantity: p.quantity, min: p.min_level })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>

        <ChartCard title={t('mdash.serviceTitle')}>
          {loading ? (
            <Skeleton className="h-32 w-full" />
          ) : (d?.serviceDue || []).length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{t('mdash.noService')}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {d.serviceDue.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {s.plate_number} · {s.service_name}
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{serviceText(s, t)}</span>
                  </span>
                  <StatusBadge status={s.state} />
                </li>
              ))}
            </ul>
          )}
        </ChartCard>
      </div>
    </>
  );
}