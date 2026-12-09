import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Package, Wallet, PackageX, AlertTriangle, PackagePlus, PackageMinus, PackageSearch, ShoppingCart,
  CircleDot, BatteryCharging, PackageCheck, ClipboardList,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDateTime, money, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import ChartCard from '../../components/ui/ChartCard.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';
import StatusBarChart from '../../components/charts/StatusBarChart.jsx';

const COLORS = { pending: '#F59E0B', approved: '#3B82F6', issued: '#059669', rejected: '#DC2626' };

const TONES = {
  blue: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  purple: 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
};

const TILES = [
  { to: '/stock-in', icon: PackagePlus, label: 'menu.stockIn', tone: 'green' },
  { to: '/stock-out', icon: PackageMinus, label: 'menu.stockOut', tone: 'amber' },
  { to: '/part-requests', icon: PackageSearch, label: 'menu.partRequests', tone: 'blue' },
  { to: '/purchase-requests', icon: ShoppingCart, label: 'menu.purchaseRequests', tone: 'purple' },
  { to: '/tires', icon: CircleDot, label: 'menu.tires', tone: 'blue' },
  { to: '/batteries', icon: BatteryCharging, label: 'menu.batteries', tone: 'green' },
];

export default function StoreDashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data: d, loading, error, reload } = useFetch('/dashboards/store', { refreshMs: 60000 });

  if (error && !d) return <ErrorCard onRetry={() => reload()} />;

  const req = d?.requests || {};
  const row1 = [
    { to: '/inventory', title: 'sdash.stat.parts', value: d?.totalParts, icon: Package, color: 'blue' },
    { to: '/inventory', title: 'sdash.stat.value', value: d ? money(d.stockValue) : '—', icon: Wallet, color: 'green' },
    { to: '/inventory', title: 'sdash.stat.low', value: d?.lowStockCount, icon: AlertTriangle, color: 'amber' },
    { to: '/inventory', title: 'sdash.stat.out', value: d?.outOfStock, icon: PackageX, color: 'red' },
  ];
  const row2 = [
    { to: '/part-requests', title: 'sdash.stat.pendingReq', value: req.pending, icon: ClipboardList, color: 'amber' },
    { to: '/part-requests', title: 'sdash.stat.toIssue', value: req.approved, icon: PackageCheck, color: 'blue' },
    { to: '/purchase-requests', title: 'sdash.stat.purchases', value: d?.openPurchases, icon: ShoppingCart, color: 'amber' },
    {
      to: '/tires',
      title: 'sdash.stat.tiresBatteries',
      value: d ? `${d.tiresInStock} / ${d.batteriesInStock}` : '—',
      icon: CircleDot,
      color: 'green',
    },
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
      <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.welcome', { name: user.full_name })} />

      {(req.approved || 0) > 0 && (
        <Link
          to="/part-requests"
          className="mb-3 flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm font-semibold text-blue-800 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200"
        >
          <PackageCheck className="h-5 w-5 shrink-0" /> {t('sdash.bannerIssue', { count: req.approved })}
        </Link>
      )}
      {(req.pending || 0) > 0 && (
        <Link
          to="/part-requests"
          className="mb-3 flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <ClipboardList className="h-5 w-5 shrink-0" /> {t('sdash.bannerPending', { count: req.pending })}
        </Link>
      )}

      <div className="mt-3">{grid(row1)}</div>
      <div className="mt-4">{grid(row2)}</div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">{t('sdash.quick')}</h2>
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
        <ChartCard title={t('sdash.lowTitle')} className="xl:col-span-2">
          {loading ? (
            <Skeleton className="h-40 w-full" />
          ) : (d?.lowStock || []).length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">{t('sdash.noLow')}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {d.lowStock.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <Link to={`/inventory/${p.id}`} className="min-w-0 flex-1 hover:underline">
                    <span className="block font-medium">{p.name}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{p.part_no}</span>
                  </Link>
                  <span className={`shrink-0 text-xs font-semibold ${Number(p.quantity) === 0 ? 'text-red-600' : 'text-amber-600'}`}>
                    {t('sdash.left', { quantity: num(p.quantity, 0), unit: p.unit, min: p.min_level })}
                  </span>
                  <Link to={`/stock-in?part=${p.id}`} className="btn-secondary !py-1.5">
                    <PackagePlus className="h-4 w-4" /> {t('menu.stockIn')}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>

        <ChartCard title={t('sdash.requestsTitle')}>
          {loading ? <Skeleton className="h-64 w-full" /> : <StatusBarChart counts={req} colors={COLORS} />}
        </ChartCard>
      </div>

      <ChartCard title={t('sdash.movementsTitle')} className="mt-6">
        {loading ? (
          <Skeleton className="h-32 w-full" />
        ) : (d?.recentMovements || []).length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">{t('sdash.noMovements')}</p>
        ) : (
          <>
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {d.recentMovements.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{m.part_name}</span>
                    <span className="block text-xs text-slate-400">{formatDateTime(m.created_at)}</span>
                  </span>
                  <span className={`shrink-0 font-semibold ${m.movement_type === 'in' ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {m.movement_type === 'in' ? '+' : '−'}
                    {num(m.quantity, 0)} {m.unit}
                  </span>
                </li>
              ))}
            </ul>
            <Link to="/stock-history" className="mt-3 inline-block text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
              {t('dashboard.viewAll')} →
            </Link>
          </>
        )}
      </ChartCard>
    </>
  );
}