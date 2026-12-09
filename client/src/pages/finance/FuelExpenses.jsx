import { useTranslation } from 'react-i18next';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Wallet, Droplets, ShieldAlert, Fuel } from 'lucide-react';
import { useFetch } from '../../hooks/useFetch.js';
import { money, num } from '../../utils/format.js';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import ChartCard from '../../components/ui/ChartCard.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';

const EDIT = ['system_admin', 'fleet_manager', 'finance'];
const REMOVE = ['system_admin', 'fleet_manager'];

function MonthlyChart() {
  const { t } = useTranslation();
  const { data, loading } = useFetch('/fuel/stats');

  return (
    <ChartCard title={t('fuelx.chartTitle')} className="mb-6">
      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.monthly || []} margin={{ left: 0, right: 10 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
              <XAxis dataKey="month" tick={{ fill: '#64748B', fontSize: 11 }} />
              <YAxis tick={{ fill: '#64748B', fontSize: 11 }} width={60} />
              <Tooltip formatter={(v, name) => (name === 'liters' ? `${num(v, 0)} L` : money(v))} />
              <Bar dataKey="cost" name="cost" fill="#3B82F6" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export default function FuelExpenses() {
  return (
    <ResourcePage
      title="menu.fuelExpenses"
      subtitle="fuelx.subtitle"
      endpoint="/fuel"
      lookups={['vehicles']}
      canEdit={EDIT}
      canDelete={REMOVE}
      deleteLabel={(r) => `${r.plate_number} · ${r.fuel_date}`}
      searchPlaceholder="fuelx.search"
      top={<MonthlyChart />}
      stats={{
        endpoint: '/fuel/stats',
        items: [
          { label: 'fuelx.stat.month', icon: Wallet, color: 'blue', value: (d) => money(d.thisMonth.cost) },
          { label: 'fuelx.stat.liters', icon: Droplets, color: 'green', value: (d) => `${num(d.thisMonth.liters, 0)} L` },
          {
            label: 'fuelx.stat.year',
            icon: Fuel,
            color: 'amber',
            value: (d) => money(d.monthly.reduce((s, m) => s + m.cost, 0)),
          },
          { label: 'fuelx.stat.flags', icon: ShieldAlert, color: 'red', value: (d) => d.openFlags, to: '/fuel/flags' },
        ],
      }}
      columns={[
        { key: 'fuel_date', header: 'fuelx.col.date', type: 'datetime', nowrap: true },
        { key: 'plate_number', header: 'fuelx.col.vehicle', sub: (r) => r.driver_name },
        { key: 'station', header: 'fuelx.col.station' },
        { key: 'liters', header: 'fuelx.col.liters', type: 'number' },
        { key: 'price_per_liter', header: 'fuelx.col.price', type: 'money', nowrap: true },
        { key: 'total_cost', header: 'fuelx.col.total', type: 'money', nowrap: true },
        { key: 'odometer', header: 'fuelx.col.odometer', type: 'number', digits: 0 },
        { key: 'km_per_liter', header: 'fuelx.col.efficiency', type: 'number' },
        {
          key: 'voucher_code',
          header: 'fuelx.col.voucher',
          render: (r) => (r.voucher_code ? <span className="font-mono text-xs">{r.voucher_code}</span> : <span className="text-slate-400">—</span>),
        },
        {
          key: 'flagged',
          header: 'fuelx.col.flag',
          render: (r, ctx) => (r.flagged ? <StatusBadge status="warning" label={ctx.t('fuelx.flagged')} /> : <span className="text-slate-400">—</span>),
        },
        {
          key: 'receipt_photo',
          header: 'fuelx.col.receipt',
          render: (r, ctx) =>
            r.receipt_photo ? (
              <a href={r.receipt_photo} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline dark:text-blue-400">
                {ctx.t('fuelx.receipt')}
              </a>
            ) : (
              <span className="text-slate-400">—</span>
            ),
        },
      ]}
      filters={[
        { key: 'vehicle_id', label: 'fuelx.col.vehicle', lookup: 'vehicles' },
        { key: 'flagged', label: 'fuelx.col.flag', options: [{ value: '1', label: 'fuelx.flaggedOnly' }] },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
      form={{
        editTitle: 'fuelx.edit',
        size: 'md',
        columns: 1,
        fields: [
          { name: 'price_per_liter', label: 'fuelx.f.price', type: 'number', min: 0.01, required: true },
          { name: 'station', label: 'fuelx.f.station', maxLength: 120 },
          { name: 'receipt', label: 'fuelx.f.receipt', type: 'file', accept: 'image/*' },
        ],
      }}
    />
  );
}