import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { usePaged } from '../../hooks/usePaged.js';
import { localName } from '../../utils/helpers.js';
import { money, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import ChartCard from '../../components/ui/ChartCard.jsx';
import BudgetPanel from '../../components/ui/BudgetPanel.jsx';
import ProgressBar from '../../components/ui/ProgressBar.jsx';
import FilterBar from '../../components/ui/FilterBar.jsx';
import ServerTable from '../../components/ui/ServerTable.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const CATEGORY_COLORS = {
  fuel: '#3B82F6', maintenance: '#D97706', trip: '#6366F1', insurance: '#059669',
  per_diem: '#EC4899', parts: '#8B5CF6', other: '#94A3B8',
};
const CATEGORIES = ['fuel', 'maintenance', 'trip', 'insurance', 'per_diem', 'parts', 'other'];

export default function DepartmentBudget() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const deptId = user.department_id;

  const summary = useFetch(`/budgets/${deptId}/summary`, { params: { year }, enabled: !!deptId });
  const quotas = useFetch('/fuel-quotas', { params: { limit: 12 }, enabled: !!deptId });
  const paged = usePaged('/expenses', {
    pageSize: 10,
    initialParams: { from: `${thisYear}-01-01`, to: `${thisYear}-12-31` },
  });

  useEffect(() => {
    paged.setFilter({ from: `${year}-01-01`, to: `${year}-12-31` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  if (!deptId) {
    return (
      <>
        <PageHeader title={t('dbudget.title')} />
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          {t('ddash.noDepartment')}
        </div>
      </>
    );
  }
  if (summary.error && !summary.data) return <ErrorCard onRetry={() => summary.reload()} />;

  const s = summary.data;
  const categoryData = (s?.byCategory || []).map((c) => ({
    key: c.category,
    name: t(`expenseCategory.${c.category}`, { defaultValue: c.category }),
    value: c.total,
  }));

  const columns = [
    { key: 'expense_date', header: 'dbudget.col.date', type: 'date', nowrap: true },
    { key: 'category', header: 'dbudget.col.category', type: 'i18n', prefix: 'expenseCategory' },
    { key: 'description', header: 'dbudget.col.description' },
    { key: 'plate_number', header: 'dbudget.col.vehicle' },
    { key: 'amount', header: 'dbudget.col.amount', type: 'money', align: 'right', nowrap: true },
  ];

  return (
    <>
      <PageHeader
        title={t('dbudget.title')}
        subtitle={`${s ? localName(s.department, 'name', i18n.language) : ''} · ${t('dbudget.subtitle')}`}
        actions={
          <select className="input !w-auto" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label={t('dbudget.year')}>
            {[thisYear, thisYear - 1, thisYear - 2].map((y) => (
              <option key={y} value={y}>
                {t('dbudget.year')}: {y}
              </option>
            ))}
          </select>
        }
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <ChartCard title={t('ddash.budgetTitle', { year })}>
          {summary.loading || !s ? (
            <Skeleton className="h-40 w-full" />
          ) : s.has_budget ? (
            <BudgetPanel amount={s.amount} spent={s.spent} remaining={s.remaining} percent={s.percent_used} />
          ) : (
            <div>
              <p className="text-2xl font-bold">{money(s.spent)}</p>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('dbudget.noBudget', { year })}</p>
            </div>
          )}
        </ChartCard>

        <ChartCard title={t('dbudget.byCategory')}>
          {summary.loading ? (
            <Skeleton className="h-64 w-full" />
          ) : categoryData.length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-400">{t('common.noData')}</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={2}>
                    {categoryData.map((c) => (
                      <Cell key={c.key} fill={CATEGORY_COLORS[c.key] || '#64748B'} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => money(v)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard title={t('dbudget.monthly')}>
          {summary.loading ? (
            <Skeleton className="h-64 w-full" />
          ) : (s?.monthly || []).length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-400">{t('common.noData')}</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={s.monthly} margin={{ left: 0, right: 10 }}>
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

      <div className="card mt-6 overflow-hidden">
        <div className="border-b border-slate-200 p-4 font-semibold dark:border-slate-700">{t('dbudget.quotaTitle')}</div>
        {quotas.loading ? (
          <Skeleton className="m-4 h-24" />
        ) : (quotas.data?.data || []).length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">{t('dbudget.noQuota')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">{t('dbudget.quotaCol.month')}</th>
                  <th className="px-4 py-3">{t('dbudget.quotaCol.quota')}</th>
                  <th className="px-4 py-3">{t('dbudget.quotaCol.used')}</th>
                  <th className="px-4 py-3">{t('dbudget.quotaCol.remaining')}</th>
                  <th className="w-48 px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {quotas.data.data.map((q) => {
                  const pct = q.quota_liters > 0 ? (q.used_liters / q.quota_liters) * 100 : 0;
                  return (
                    <tr key={q.id}>
                      <td className="px-4 py-3 font-medium">{q.month}</td>
                      <td className="px-4 py-3">{num(q.quota_liters, 0)} L</td>
                      <td className="px-4 py-3">{num(q.used_liters, 0)} L</td>
                      <td className={`px-4 py-3 ${q.remaining_liters < 0 ? 'font-semibold text-red-600' : ''}`}>{num(q.remaining_liters, 0)} L</td>
                      <td className="px-4 py-3">
                        <ProgressBar percent={pct} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">{t('dbudget.expensesTitle')}</h2>
      <FilterBar
        params={paged.params}
        onChange={paged.setFilter}
        onReset={() => paged.setFilter({ q: '', category: '' })}
        searchPlaceholder="dbudget.search"
        filters={[{ key: 'category', label: 'dbudget.col.category', options: CATEGORIES, prefix: 'expenseCategory' }]}
      />
      <ServerTable
        columns={columns}
        data={paged.data}
        loading={paged.loading}
        meta={paged.meta}
        onPage={paged.setPage}
        onLimit={paged.setLimit}
        ctx={{ t, lang: i18n.language }}
      />
      {typeof paged.extra.total_amount === 'number' && (
        <p className="mt-3 text-right text-sm font-semibold">
          {t('dbudget.total')}: {money(paged.extra.total_amount)}
        </p>
      )}
    </>
  );
}