import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Ticket, Wrench, ShoppingCart, Wallet, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { money } from '../../utils/format.js';
import { localName } from '../../utils/helpers.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import ChartCard from '../../components/ui/ChartCard.jsx';
import ProgressBar from '../../components/ui/ProgressBar.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const CAT = {
  fuel: '#3B82F6', maintenance: '#D97706', trip: '#6366F1', insurance: '#059669',
  per_diem: '#EC4899', parts: '#8B5CF6', other: '#94A3B8',
};

const TONES = {
  blue: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  purple: 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
};

const PENDING = [
  { key: 'vouchers', to: '/vouchers?status=issued', icon: Ticket, tone: 'blue' },
  { key: 'workOrders', to: '/repair-expenses?pending=1', icon: Wrench, tone: 'amber' },
  { key: 'purchases', to: '/purchase-requests', icon: ShoppingCart, tone: 'purple' },
  { key: 'perDiems', to: '/per-diem?status=pending', icon: Wallet, tone: 'green' },
];

export default function FinanceDashboard() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { data: d, loading, error, reload } = useFetch('/dashboards/finance', { refreshMs: 60000 });

  if (error && !d) return <ErrorCard onRetry={() => reload()} />;

  const cat = (d?.monthByCategory || []).map((c) => ({
    key: c.category,
    name: t(`expenseCategory.${c.category}`, { defaultValue: c.category }),
    value: c.total,
  }));

  return (
    <>
      <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.welcome', { name: user.full_name })} />

      {d &&
        (d.pendingTotal > 0 ? (
          <div className="mb-6 flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <AlertTriangle className="h-5 w-5 shrink-0" /> {t('fin.dash.banner', { count: d.pendingTotal })}
          </div>
        ) : (
          <div className="mb-6 flex items-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0" /> {t('fin.dash.allClear')}
          </div>
        ))}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {PENDING.map(({ key, to, icon: Icon, tone }) => {
          const p = d?.pending?.[key];
          return (
            <Link key={key} to={to} className="card p-5 transition hover:shadow-md">
              <div className="flex items-center gap-4">
                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}>
                  <Icon className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm text-slate-500 dark:text-slate-400">{t(`fin.dash.pending.${key}`)}</p>
                  {loading || !p ? (
                    <Skeleton className="mt-1 h-7 w-20" />
                  ) : (
                    <>
                      <p className="text-2xl font-bold">{t('fin.dash.items', { count: p.count })}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{money(p.amount)}</p>
                    </>
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <ChartCard title={t('fin.dash.monthTitle')}>
          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : cat.length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-400">{t('common.noData')}</p>
          ) : (
            <>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={cat} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={2}>
                      {cat.map((c) => (
                        <Cell key={c.key} fill={CAT[c.key] || '#64748B'} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => money(v)} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 text-center text-sm font-semibold">{t('fin.dash.monthTotal', { amount: money(d.monthTotal) })}</p>
            </>
          )}
        </ChartCard>

        <ChartCard title={t('fin.dash.trendTitle')} className="xl:col-span-2">
          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d?.trend || []} margin={{ left: 0, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="month" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#64748B', fontSize: 11 }} width={60} />
                  <Tooltip formatter={(v) => money(v)} />
                  <Bar dataKey="total" fill="#3B82F6" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>

      <ChartCard title={t('fin.dash.riskTitle')} className="mt-6">
        {loading ? (
          <Skeleton className="h-24 w-full" />
        ) : (d?.budgetsAtRisk || []).length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">{t('fin.dash.noRisk')}</p>
        ) : (
          <>
            <ul className="space-y-4">
              {d.budgetsAtRisk.map((b) => (
                <li key={b.department_id}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-medium">{localName(b, 'name', i18n.language)}</span>
                    <span className={b.percent_used >= 100 ? 'font-semibold text-red-600' : 'text-amber-600'}>
                      {t('fin.dash.used', { percent: b.percent_used, amount: money(b.amount) })}
                    </span>
                  </div>
                  <ProgressBar percent={b.percent_used} className="mt-1.5 !h-2" />
                </li>
              ))}
            </ul>
            <Link to="/budgets" className="mt-4 inline-block text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
              {t('dashboard.viewAll')} →
            </Link>
          </>
        )}
      </ChartCard>
    </>
  );
}