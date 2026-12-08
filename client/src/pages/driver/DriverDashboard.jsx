import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ClipboardCheck, ClipboardList, Fuel, Wrench, CalendarDays, AlertTriangle, Route, Gauge, Ticket,
  Receipt, Wallet, CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDate, formatTime, money, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import ScoreRing from '../../components/ui/ScoreRing.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const TONES = {
  blue: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  red: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300',
  purple: 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
};

const ACTIONS = [
  { to: '/pre-trip', icon: ClipboardCheck, key: 'preTrip', tone: 'blue' },
  { to: '/post-trip', icon: ClipboardList, key: 'postTrip', tone: 'blue' },
  { to: '/fuel-logs', icon: Fuel, key: 'fuelLogs', tone: 'green' },
  { to: '/breakdown', icon: Wrench, key: 'breakdown', tone: 'amber' },
  { to: '/report-incident', icon: AlertTriangle, key: 'reportIncident', tone: 'red' },
  { to: '/leaves', icon: CalendarDays, key: 'leaves', tone: 'purple' },
];

export default function DriverDashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data: d, loading, error, reload } = useFetch('/dashboards/driver', { refreshMs: 60000 });

  if (error && !d) {
    if (error.response?.data?.message === 'errors.driverProfileMissing') {
      return (
        <>
          <PageHeader title={t('dashboard.title')} />
          <div className="card p-8 text-center text-sm text-slate-600 dark:text-slate-300">{t('drvdash.noProfile')}</div>
        </>
      );
    }
    return <ErrorCard onRetry={() => reload()} />;
  }

  const days = d ? Number(d.profile.license_days_left) : null;

  return (
    <>
      <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.welcome', { name: user.full_name })} />

      {days !== null && days <= 30 && (
        <div
          className={`mb-4 flex gap-3 rounded-xl border p-4 text-sm ${
            days < 0
              ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200'
              : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200'
          }`}
        >
          <AlertTriangle className="h-5 w-5 shrink-0" />
          {days < 0 ? t('drvdash.licenseExpired') : t('drvdash.licenseExpiring', { days })}
        </div>
      )}

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t('drvdash.myTrips')}</h2>
        <Link to="/trips" className="text-sm font-medium text-blue-700 hover:underline dark:text-blue-400">
          {t('dashboard.viewAll')} →
        </Link>
      </div>

      <div className="mb-8 space-y-3">
        {loading && <Skeleton className="h-28 w-full" />}
        {!loading && (d?.trips || []).length === 0 && (
          <div className="card p-6 text-center text-sm text-slate-500 dark:text-slate-400">{t('drvdash.noTrips')}</div>
        )}
        {(d?.trips || []).map((tr) => (
          <div key={tr.id} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">
                  {tr.request_no} · {tr.destination}
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {formatDate(tr.trip_date)}
                  {tr.return_date !== tr.trip_date && ` → ${formatDate(tr.return_date)}`} · {formatTime(tr.departure_time)} · {tr.plate_number}
                </p>
              </div>
              <StatusBadge status={tr.status} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Link to={`/trips/${tr.id}`} className="btn-primary">
                {tr.status === 'in_progress' ? t('drvdash.finishTrip') : t('drvdash.openTrip')}
              </Link>
              {tr.status === 'scheduled' && !tr.pre_trip_done && (
                <Link to={`/inspections/new?type=pre_trip&trip=${tr.id}`} className="btn-secondary">
                  <ClipboardCheck className="h-4 w-4" /> {t('drvdash.preTrip')}
                </Link>
              )}
              {tr.status === 'scheduled' && tr.pre_trip_done && (
                <span className="inline-flex items-center gap-1 text-sm text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" /> {t('drvdash.preTripDone')}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      <h2 className="mb-3 text-lg font-semibold">{t('drvdash.quick')}</h2>
      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {ACTIONS.map(({ to, icon: Icon, key, tone }) => (
          <Link key={key} to={to} className="card flex flex-col items-center gap-2 p-4 text-center transition hover:shadow-md">
            <span className={`flex h-12 w-12 items-center justify-center rounded-xl ${TONES[tone]}`}>
              <Icon className="h-6 w-6" />
            </span>
            <span className="text-sm font-medium">{t(`menu.${key}`)}</span>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link to="/my-score" className="card flex items-center gap-4 p-5 transition hover:shadow-md">
          {loading ? (
            <Skeleton className="h-[88px] w-[88px] rounded-full" />
          ) : d?.score ? (
            <ScoreRing score={d.score.score} size={88} />
          ) : (
            <span className="flex h-[88px] w-[88px] items-center justify-center text-2xl text-slate-300">—</span>
          )}
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('drvdash.score')}</p>
            <p className="font-semibold">
              {d?.score ? t('drvdash.rank', { rank: d.score.rank, total: d.score.total_drivers }) : t('drvdash.noScore')}
            </p>
          </div>
        </Link>
        <StatCard loading={loading} title={t('drvdash.tripsMonth')} value={d?.thisMonth.trips} icon={Route} color="blue" />
        <StatCard loading={loading} title={t('drvdash.kmMonth')} value={d ? num(d.thisMonth.km, 0) : '—'} icon={Gauge} color="green" />
        <Link to="/fuel-logs">
          <StatCard loading={loading} title={t('drvdash.vouchers')} value={d?.approvedVouchers} icon={Ticket} color="amber" />
        </Link>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <StatCard loading={loading} title={t('drvdash.pendingLeaves')} value={d?.pendingLeaves} icon={CalendarDays} color="blue" />
        <StatCard
          loading={loading}
          title={t('drvdash.unpaidFines')}
          value={d ? `${d.unpaidFines.count} · ${money(d.unpaidFines.amount)}` : '—'}
          icon={Receipt}
          color="amber"
        />
        <StatCard
          loading={loading}
          title={t('drvdash.perDiem')}
          value={d ? `${d.perDiemOpen.count} · ${money(d.perDiemOpen.amount)}` : '—'}
          icon={Wallet}
          color="green"
        />
      </div>
    </>
  );
}