import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Truck, Activity, Users, Building2, UserCheck, AlertTriangle, ShieldCheck } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDateTime } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import ChartCard from '../../components/ui/ChartCard.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';
import VehicleStatusChart from '../../components/charts/VehicleStatusChart.jsx';

export default function AdminDashboard() {
  const { t } = useTranslation();
  const { data: d, loading, error, reload } = useFetch('/dashboards/admin', { refreshMs: 60000 });

  if (error && !d) return <ErrorCard onRetry={() => reload()} />;

  const roleData = (d?.usersByRole || []).map((r) => ({ name: t(`roles.${r.code}`), count: r.count }));
  const cards = [
    { to: '/vehicles', title: 'dash.totalFleet', value: d?.totalFleet, icon: Truck, color: 'blue' },
    { to: '/vehicles', title: 'dash.activeVehicles', value: d?.activeVehicles, icon: Activity, color: 'green' },
    { to: '/users', title: 'dashboard.totalUsers', value: d?.totalUsers, icon: Users, color: 'blue' },
    { to: '/departments', title: 'dashboard.departments', value: d?.departments, icon: Building2, color: 'amber' },
    { to: '/drivers', title: 'dash.drivers', value: d?.drivers, icon: UserCheck, color: 'green' },
    { to: '/users', title: 'dashboard.activeUsers', value: d?.activeUsers, icon: ShieldCheck, color: 'blue' },
    { to: '/audit-logs', title: 'dashboard.actionsToday', value: d?.actionsToday, icon: Activity, color: 'amber' },
    { to: '/alerts', title: 'dash.openAlerts', value: d?.openAlerts, icon: AlertTriangle, color: 'red' },
  ];

  return (
    <>
      <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.adminSubtitle')} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.title} to={c.to}>
            <StatCard loading={loading} title={t(c.title)} value={c.value} icon={c.icon} color={c.color} />
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <ChartCard title={t('dash.fleetByStatus')}>
          {loading ? <Skeleton className="h-72 w-full" /> : <VehicleStatusChart counts={d?.vehiclesByStatus} />}
        </ChartCard>

        <ChartCard title={t('dashboard.usersByRole')}>
          {loading ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={roleData} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: '#64748B', fontSize: 12 }} />
                  <YAxis type="category" dataKey="name" width={150} tick={{ fill: '#64748B', fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#3B82F6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>

      <ChartCard title={t('dashboard.recentActivity')} className="mt-6">
        {loading ? (
          <Skeleton className="h-40 w-full" />
        ) : (
          <>
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {(d?.recentActivity || []).map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{a.user_name || '—'}</span>
                    <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                      {t(`audit.actions.${a.action}`, { defaultValue: a.action })} · {a.entity}
                      {a.entity_id ? ` #${a.entity_id}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-slate-400">{formatDateTime(a.created_at)}</span>
                </li>
              ))}
            </ul>
            <Link to="/audit-logs" className="mt-3 inline-block text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
              {t('dashboard.viewAll')} →
            </Link>
          </>
        )}
      </ChartCard>
    </>
  );
}