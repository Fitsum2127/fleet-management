import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Truck, CheckCircle2, Gauge, Wrench, ClipboardList, Route, FileText, Fuel, AlertTriangle, Siren } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useFetch } from '../../hooks/useFetch.js';
import { alertText } from '../../utils/alerts.js';
import { formatDate, formatDateTime, money } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import ChartCard from '../../components/ui/ChartCard.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import VehicleStatusChart from '../../components/charts/VehicleStatusChart.jsx';

const SEVERITY = { info: 'text-blue-500', warning: 'text-amber-500', danger: 'text-red-500' };

export default function FleetDashboard() {
  const { t } = useTranslation();
  const { data: d, loading, error, reload } = useFetch('/dashboards/fleet', { refreshMs: 60000 });

  if (error && !d) return <ErrorCard onRetry={() => reload()} />;

  const by = d?.vehiclesByStatus || {};
  const row1 = [
    { title: 'dash.totalFleet', value: d?.totalFleet, icon: Truck, color: 'blue', to: '/vehicles' },
    { title: 'status.available', value: by.available, icon: CheckCircle2, color: 'green', to: '/vehicles' },
    { title: 'status.in_use', value: by.in_use, icon: Gauge, color: 'blue', to: '/vehicles' },
    { title: 'status.under_maintenance', value: by.under_maintenance, icon: Wrench, color: 'amber', to: '/vehicles' },
  ];
  const row2 = [
    { title: 'fdash.pendingRequests', value: d?.pendingCount, icon: ClipboardList, color: 'amber', to: '/trip-requests' },
    { title: 'fdash.activeTrips', value: d?.activeTripsToday, icon: Route, color: 'blue', to: '/trips' },
    { title: 'fdash.docsExpiring', value: d?.documentsExpiring, icon: FileText, color: 'red', to: '/vehicle-documents' },
    { title: 'fdash.fuelFlags', value: d?.openFuelFlags, icon: Fuel, color: 'red', to: '/fuel/flags' },
  ];
  const attention = [
    { label: 'fdash.serviceOverdue', value: d?.serviceOverdue, icon: Wrench },
    { label: 'fdash.serviceDueSoon', value: d?.serviceDueSoon, icon: Wrench },
    { label: 'fdash.docsExpiring', value: d?.documentsExpiring, icon: FileText, to: '/vehicle-documents' },
    { label: 'fdash.fuelFlags', value: d?.openFuelFlags, icon: Fuel },
  ];

  const grid = (cards) => (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((c) => (
        <Link key={c.title} to={c.to}>
          <StatCard loading={loading} title={t(c.title)} value={c.value} icon={c.icon} color={c.color} />
        </Link>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader title={t('dashboard.title')} subtitle={t('fdash.subtitle')} />

      {(d?.emergencyCount || 0) > 0 && (
        <Link
          to="/trip-requests"
          className="mb-6 flex items-center gap-3 rounded-xl border border-red-300 bg-red-600 p-4 text-white shadow hover:bg-red-700"
        >
          <Siren className="h-6 w-6 shrink-0 animate-pulse" />
          <span className="font-semibold">{t('fdash.emergencyBanner', { count: d.emergencyCount })}</span>
        </Link>
      )}

      {grid(row1)}
      <div className="mt-4">{grid(row2)}</div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <ChartCard title={t('dash.fleetByStatus')}>
          {loading ? <Skeleton className="h-72 w-full" /> : <VehicleStatusChart counts={by} />}
        </ChartCard>

        <ChartCard title={t('fdash.costsTitle')} className="xl:col-span-2">
          {loading ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d?.monthly || []} margin={{ left: 0, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="month" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#64748B', fontSize: 11 }} width={60} />
                  <Tooltip formatter={(v) => money(v)} />
                  <Legend />
                  <Bar dataKey="fuel" name={t('fdash.fuel')} fill="#3B82F6" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="maintenance" name={t('fdash.maintenance')} fill="#D97706" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <ChartCard title={t('fdash.pendingTitle')} className="xl:col-span-2">
          {loading ? (
            <Skeleton className="h-40 w-full" />
          ) : (d?.pendingRequests || []).length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{t('fdash.noPending')}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {d.pendingRequests.map((r) => (
                <li key={r.id}>
                  <Link to={`/trip-requests/${r.id}`} className="flex items-center justify-between gap-3 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-700/40">
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {r.request_no} · {r.destination}
                      </span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                        {r.requester_name} · {formatDate(r.trip_date)} · {t('fdash.passengers', { count: r.passenger_count })}
                      </span>
                    </span>
                    <StatusBadge status={r.priority} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>

        <ChartCard title={t('fdash.attentionTitle')}>
          <ul className="space-y-3">
            {attention.map((a) => {
              const Icon = a.icon;
              const body = (
                <span className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-slate-400" /> {t(a.label)}
                  </span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${(a.value || 0) > 0 ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-700'}`}>
                    {loading ? '…' : a.value || 0}
                  </span>
                </span>
              );
              return <li key={a.label}>{a.to ? <Link to={a.to}>{body}</Link> : body}</li>;
            })}
          </ul>
        </ChartCard>
      </div>

      <ChartCard title={t('fdash.alertsTitle')} className="mt-6">
        {loading ? (
          <Skeleton className="h-32 w-full" />
        ) : (d?.recentAlerts || []).length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">{t('fdash.noAlerts')}</p>
        ) : (
          <>
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {d.recentAlerts.map((a) => {
                const text = alertText(a, t);
                return (
                  <li key={a.id} className="flex gap-3 py-3">
                    <AlertTriangle className={`mt-0.5 h-5 w-5 shrink-0 ${SEVERITY[a.severity] || SEVERITY.warning}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{text.title}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">{text.message}</span>
                    </span>
                    <span className="shrink-0 text-xs text-slate-400">{formatDateTime(a.created_at)}</span>
                  </li>
                );
              })}
            </ul>
            <Link to="/alerts" className="mt-3 inline-block text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
              {t('dashboard.viewAll')} →
            </Link>
          </>
        )}
      </ChartCard>
    </>
  );
}