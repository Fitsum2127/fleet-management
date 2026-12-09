import { useTranslation } from 'react-i18next';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { Wallet, CalendarDays, Calculator } from 'lucide-react';
import { useFetch } from '../../hooks/useFetch.js';
import { localName } from '../../utils/helpers.js';
import { money, todayInput } from '../../utils/format.js';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import ChartCard from '../../components/ui/ChartCard.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';

const FIN = ['system_admin', 'finance'];
const CATEGORIES = ['fuel', 'maintenance', 'trip', 'insurance', 'per_diem', 'parts', 'other'];
const CAT = {
  fuel: '#3B82F6', maintenance: '#D97706', trip: '#6366F1', insurance: '#059669',
  per_diem: '#EC4899', parts: '#8B5CF6', other: '#94A3B8',
};

const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

function Charts() {
  const { t, i18n } = useTranslation();
  const { data, loading } = useFetch('/expenses/summary');

  const byCategory = (data?.byCategory || []).map((c) => ({
    key: c.category,
    name: t(`expenseCategory.${c.category}`, { defaultValue: c.category }),
    value: c.total,
  }));
  const byDepartment = (data?.byDepartment || []).map((d) => ({ name: localName(d, 'name', i18n.language), total: d.total }));

  const empty = <p className="py-16 text-center text-sm text-slate-400">{t('common.noData')}</p>;

  return (
    <div className="mb-6 grid gap-6 xl:grid-cols-3">
      <ChartCard title={t('expx.byCategory')}>
        {loading ? (
          <Skeleton className="h-64 w-full" />
        ) : byCategory.length === 0 ? (
          empty
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={byCategory} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={2}>
                  {byCategory.map((c) => (
                    <Cell key={c.key} fill={CAT[c.key] || '#64748B'} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => money(v)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>

      <ChartCard title={t('expx.byMonth')}>
        {loading ? (
          <Skeleton className="h-64 w-full" />
        ) : (data?.byMonth || []).length === 0 ? (
          empty
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byMonth} margin={{ left: 0, right: 10 }}>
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

      <ChartCard title={t('expx.byDepartment')}>
        {loading ? (
          <Skeleton className="h-64 w-full" />
        ) : byDepartment.length === 0 ? (
          empty
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byDepartment} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis type="number" tick={{ fill: '#64748B', fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fill: '#64748B', fontSize: 10 }} />
                <Tooltip formatter={(v) => money(v)} />
                <Bar dataKey="total" fill="#059669" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>
    </div>
  );
}

export default function Expenses() {
  return (
    <ResourcePage
      title="menu.expenses"
      subtitle="expx.subtitle"
      endpoint="/expenses"
      lookups={['departments', 'vehicles']}
      canCreate={FIN}
      canDelete={FIN}
      deletable={(r) => !r.reference_type}
      deleteLabel={(r) => `${r.description || r.category} · ${money(r.amount)}`}
      searchPlaceholder="expx.search"
      top={<Charts />}
      stats={{
        endpoint: '/expenses/summary',
        items: [
          { label: 'expx.stat.total', icon: Wallet, color: 'blue', value: (d) => money(d.byMonth.reduce((s, m) => s + m.total, 0)) },
          {
            label: 'expx.stat.month',
            icon: CalendarDays,
            color: 'green',
            value: (d) => money(d.byMonth.find((m) => m.month === thisMonth())?.total || 0),
          },
          {
            label: 'expx.stat.average',
            icon: Calculator,
            color: 'amber',
            value: (d) => money(d.byMonth.reduce((s, m) => s + m.total, 0) / Math.max(d.byMonth.length, 1)),
          },
        ],
      }}
      columns={[
        { key: 'expense_date', header: 'expx.col.date', type: 'date', nowrap: true },
        { key: 'category', header: 'expx.col.category', type: 'i18n', prefix: 'expenseCategory' },
        { key: 'description', header: 'expx.col.description', sub: (r) => r.created_by_name },
        { key: 'plate_number', header: 'expx.col.vehicle' },
        { key: 'department_name', header: 'common.department', type: 'local' },
        { key: 'amount', header: 'expx.col.amount', type: 'money', align: 'right', nowrap: true },
      ]}
      filters={[
        { key: 'category', label: 'expx.col.category', options: CATEGORIES, prefix: 'expenseCategory' },
        { key: 'department_id', label: 'common.department', lookup: 'departments' },
        { key: 'vehicle_id', label: 'expx.col.vehicle', lookup: 'vehicles' },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
      form={{
        title: 'expx.add',
        createLabel: 'expx.add',
        size: 'md',
        columns: 1,
        fields: [
          { name: 'category', label: 'expx.col.category', type: 'select', options: CATEGORIES, prefix: 'expenseCategory', required: true, default: 'other' },
          { name: 'amount', label: 'expx.f.amount', type: 'number', min: 0.01, required: true },
          { name: 'department_id', label: 'common.department', type: 'select', lookup: 'departments' },
          { name: 'vehicle_id', label: 'expx.col.vehicle', type: 'select', lookup: 'vehicles' },
          { name: 'description', label: 'expx.col.description', maxLength: 255 },
          { name: 'expense_date', label: 'expx.col.date', type: 'date', default: todayInput },
        ],
      }}
    />
  );
}