import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ClipboardList, Clock, Truck, CheckCircle2, Plus, Check, X, UserCheck, ArrowRight, Megaphone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDate, num } from '../../utils/format.js';
import { localName } from '../../utils/helpers.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import ChartCard from '../../components/ui/ChartCard.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import ActionButton from '../../components/ui/ActionButton.jsx';
import ProgressBar from '../../components/ui/ProgressBar.jsx';
import BudgetPanel from '../../components/ui/BudgetPanel.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';
import RequestStatusChart from '../../components/charts/RequestStatusChart.jsx';

const approveAction = {
  key: 'approve',
  label: 'trip.approve',
  icon: Check,
  variant: 'success',
  iconOnly: true,
  confirm: (r) => ({ title: 'trip.approveTitle', message: 'trip.approveMsg', params: { no: r.request_no } }),
  request: (r) => ({ method: 'post', url: `/trip-requests/${r.id}/dept-decision`, data: { decision: 'approve' } }),
  success: 'trip.approved',
};

const rejectAction = {
  key: 'reject',
  label: 'trip.reject',
  icon: X,
  variant: 'danger',
  iconOnly: true,
  form: {
    title: 'trip.rejectTitle',
    size: 'sm',
    columns: 1,
    submitLabel: 'trip.reject',
    fields: [{ name: 'comment', label: 'common.reason', type: 'textarea', required: true, maxLength: 500 }],
  },
  request: (r, values) => ({
    method: 'post',
    url: `/trip-requests/${r.id}/dept-decision`,
    data: { decision: 'reject', comment: values.comment },
  }),
  success: 'trip.rejected',
};

export default function DepartmentDashboard() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { data: d, loading, error, reload } = useFetch('/dashboards/department', { refreshMs: 60000 });
  const pending = useFetch('/trip-requests', {
    params: { status: 'pending_dept_head', limit: 10 },
    enabled: !!d?.isHead,
  });
  const news = useFetch('/announcements', { params: { limit: 3 } });

  if (error && !d) return <ErrorCard onRetry={() => reload()} />;

  const by = d?.requestsByStatus || {};
  const toApprove = (pending.data?.data || []).filter((r) => r.requester_id !== user.id).slice(0, 5);
  const refreshAll = () => {
    reload(true);
    pending.reload(true);
  };

  const cards = [
    { title: 'ddash.stat.total', value: d?.totalRequests, icon: ClipboardList, color: 'blue' },
    { title: 'ddash.stat.inReview', value: (by.pending_dept_head || 0) + (by.pending_fleet_manager || 0), icon: Clock, color: 'amber' },
    { title: 'ddash.stat.active', value: (by.assigned || 0) + (by.in_progress || 0), icon: Truck, color: 'blue' },
    { title: 'ddash.stat.completed', value: by.completed || 0, icon: CheckCircle2, color: 'green' },
  ];

  const quota = d?.quota;
  const quotaPercent = quota && quota.quota_liters > 0 ? (quota.used_liters / quota.quota_liters) * 100 : 0;
  const departmentName = localName(user, 'department_name', i18n.language);

  return (
    <>
      <PageHeader
        title={t('dashboard.title')}
        subtitle={departmentName ? `${departmentName} · ${t('ddash.subtitle')}` : t('ddash.subtitle')}
        actions={
          <Link to="/trip-requests/new" className="btn-primary">
            <Plus className="h-4 w-4" /> {t('ddash.newRequest')}
          </Link>
        }
      />

      {!user.department_id && (
        <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          {t('ddash.noDepartment')}
        </div>
      )}

      {(d?.pendingApprovals || 0) > 0 && (
        <Link
          to="/trip-requests"
          className="mb-6 flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <UserCheck className="h-5 w-5 shrink-0" />
          <span className="flex-1 text-sm font-semibold">{t('ddash.pendingBanner', { count: d.pendingApprovals })}</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.title} to="/trip-requests">
            <StatCard loading={loading} title={t(c.title)} value={c.value} icon={c.icon} color={c.color} />
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <ChartCard title={t('ddash.statusTitle')}>
          {loading ? <Skeleton className="h-64 w-full" /> : <RequestStatusChart counts={by} />}
        </ChartCard>

        <ChartCard title={t('ddash.budgetTitle', { year: d?.budget?.year || new Date().getFullYear() })}>
          {loading ? (
            <Skeleton className="h-40 w-full" />
          ) : d?.budget ? (
            <>
              <BudgetPanel
                amount={d.budget.amount}
                spent={d.budget.spent}
                remaining={d.budget.remaining}
                percent={d.budget.percent_used}
              />
              <Link to="/department-budget" className="mt-4 inline-block text-sm font-medium text-blue-700 hover:underline dark:text-blue-400">
                {t('ddash.openBudget')} →
              </Link>
            </>
          ) : (
            <p className="py-10 text-center text-sm text-slate-400">{t('ddash.noBudget')}</p>
          )}
        </ChartCard>

        <ChartCard title={t('ddash.quotaTitle', { month: quota?.month || '' })}>
          {loading ? (
            <Skeleton className="h-40 w-full" />
          ) : quota ? (
            <div>
              <p className="text-2xl font-bold">{num(quota.used_liters, 0)} L</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t('ddash.quotaUsed', { used: num(quota.used_liters, 0), quota: num(quota.quota_liters, 0) })}
              </p>
              <ProgressBar percent={quotaPercent} className="my-3" />
              <p className={`text-sm ${quota.remaining_liters < 0 ? 'font-semibold text-red-600' : ''}`}>
                {t('ddash.quotaRemaining', { remaining: num(quota.remaining_liters, 0) })}
              </p>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-slate-400">{t('ddash.noQuota')}</p>
          )}
        </ChartCard>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        {d?.isHead && (
          <ChartCard title={t('ddash.pendingTitle')}>
            {pending.loading ? (
              <Skeleton className="h-32 w-full" />
            ) : toApprove.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">{t('ddash.noPending')}</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {toApprove.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                    <Link to={`/trip-requests/${r.id}`} className="min-w-0 flex-1 text-sm hover:underline">
                      <span className="block font-medium">
                        {r.request_no} · {r.destination}
                      </span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                        {r.requester_name} · {formatDate(r.trip_date)} · {t('fdash.passengers', { count: r.passenger_count })}
                      </span>
                    </Link>
                    <div className="flex shrink-0 gap-1">
                      <ActionButton row={r} action={approveAction} onDone={refreshAll} />
                      <ActionButton row={r} action={rejectAction} onDone={refreshAll} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </ChartCard>
        )}

        <ChartCard title={t('ddash.recentTitle')} className={d?.isHead ? '' : 'xl:col-span-2'}>
          {loading ? (
            <Skeleton className="h-32 w-full" />
          ) : (d?.recentRequests || []).length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{t('ddash.noRecent')}</p>
          ) : (
            <>
              <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {d.recentRequests.map((r) => (
                  <li key={r.id}>
                    <Link to={`/trip-requests/${r.id}`} className="flex items-center justify-between gap-3 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-700/40">
                      <span className="min-w-0">
                        <span className="block font-medium">
                          {r.request_no} · {r.destination}
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{formatDate(r.trip_date)}</span>
                      </span>
                      <StatusBadge status={r.status} />
                    </Link>
                  </li>
                ))}
              </ul>
              <Link to="/trip-requests" className="mt-3 inline-block text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
                {t('dashboard.viewAll')} →
              </Link>
            </>
          )}
        </ChartCard>
      </div>

      <ChartCard title={t('ddash.newsTitle')} className="mt-6">
        {news.loading ? (
          <Skeleton className="h-24 w-full" />
        ) : (news.data?.data || []).length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">{t('ddash.noNews')}</p>
        ) : (
          <>
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {news.data.data.map((a) => (
                <li key={a.id} className="flex gap-3 py-3">
                  <Megaphone className="mt-0.5 h-5 w-5 shrink-0 text-blue-500" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{a.title}</p>
                    <p className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{a.body}</p>
                    <p className="mt-1 text-xs text-slate-400">{formatDate(a.created_at)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <Link to="/announcements" className="mt-3 inline-block text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
              {t('dashboard.viewAll')} →
            </Link>
          </>
        )}
      </ChartCard>
    </>
  );
}