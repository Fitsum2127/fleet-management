import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Users, UserCheck, Building2, Activity, Construction } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import api from '../api/axios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDateTime, localName } from '../utils/helpers.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import StatCard from '../components/ui/StatCard.jsx';
import ChartCard from '../components/ui/ChartCard.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';

function AdminDashboard() {
  const { t } = useTranslation();
  const [summary, setSummary] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/dashboard/admin'), api.get('/audit-logs?limit=8')])
      .then(([s, a]) => {
        setSummary(s.data);
        setRecent(a.data.data);
      })
      .finally(() => setLoading(false));
  }, []);

  const chartData = (summary?.usersByRole || []).map((r) => ({ name: t(`roles.${r.code}`), count: r.count }));

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard loading={loading} title={t('dashboard.totalUsers')} value={summary?.totalUsers} icon={Users} color="blue" />
        <StatCard loading={loading} title={t('dashboard.activeUsers')} value={summary?.activeUsers} icon={UserCheck} color="green" />
        <StatCard loading={loading} title={t('dashboard.departments')} value={summary?.departments} icon={Building2} color="amber" />
        <StatCard loading={loading} title={t('dashboard.actionsToday')} value={summary?.actionsToday} icon={Activity} color="red" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <ChartCard title={t('dashboard.usersByRole')}>
          {loading ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ left: 10, right: 20 }}>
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

        <ChartCard title={t('dashboard.recentActivity')}>
          {loading ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <>
              <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {recent.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{a.user_name || '—'}</span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                        {t(`audit.actions.${a.action}`, { defaultValue: a.action })} · {a.entity}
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
      </div>
    </>
  );
}

function GenericDashboard({ user }) {
  const { t, i18n } = useTranslation();
  return (
    <div className="card p-8 text-center">
      <Construction className="mx-auto mb-3 h-10 w-10 text-amber-500" />
      <p className="text-slate-600 dark:text-slate-300">{t('dashboard.comingSoon')}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-6 text-sm">
        <div>
          <p className="text-slate-400">{t('dashboard.yourRole')}</p>
          <p className="font-semibold">{t(`roles.${user.role}`)}</p>
        </div>
        <div>
          <p className="text-slate-400">{t('dashboard.yourDepartment')}</p>
          <p className="font-semibold">{localName(user, 'department_name', i18n.language) || '—'}</p>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isAdmin = user.role === 'system_admin';

  return (
    <>
      <PageHeader
        title={t('dashboard.title')}
        subtitle={isAdmin ? t('dashboard.adminSubtitle') : t('dashboard.welcome', { name: user.full_name })}
      />
      {isAdmin ? <AdminDashboard /> : <GenericDashboard user={user} />}
    </>
  );
}