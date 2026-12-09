import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ScanLine, LogOut, LogIn, XCircle, Car, History, ListChecks } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDateTime, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import ChartCard from '../../components/ui/ChartCard.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

export default function SecurityDashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const today = useFetch('/gate/today', { refreshMs: 15000 });
  const out = useFetch('/gate/passes', { params: { status: 'exited', limit: 20 }, refreshMs: 30000 });

  if (today.error && !today.data) return <ErrorCard onRetry={() => today.reload()} />;

  const d = today.data;
  const cards = [
    { title: 'sec.stat.exits', value: d?.exits, icon: LogOut, color: 'blue' },
    { title: 'sec.stat.entries', value: d?.entries, icon: LogIn, color: 'green' },
    { title: 'sec.stat.rejected', value: d?.rejected, icon: XCircle, color: 'red' },
    { title: 'sec.stat.out', value: d?.vehicles_out, icon: Car, color: 'amber' },
  ];

  return (
    <>
      <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.welcome', { name: user.full_name })} />

      <Link
        to="/gate-scan"
        className="mb-6 flex items-center justify-center gap-3 rounded-2xl bg-primary px-6 py-6 text-xl font-bold text-white shadow-lg transition hover:bg-blue-900 dark:bg-blue-500 dark:hover:bg-blue-600"
      >
        <ScanLine className="h-9 w-9" /> {t('sec.scanButton')}
      </Link>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <StatCard key={c.title} loading={today.loading} title={t(c.title)} value={c.value} icon={c.icon} color={c.color} />
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <ChartCard title={t('sec.outTitle')}>
          {out.loading ? (
            <Skeleton className="h-32 w-full" />
          ) : (out.data?.data || []).length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{t('sec.noneOut')}</p>
          ) : (
            <>
              <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {out.data.data.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="block font-semibold">{p.plate_number}</span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                        {p.driver_name} · {p.destination}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-slate-500 dark:text-slate-400">
                      {formatDateTime(p.exit_time)}
                      <br />
                      {num(p.exit_odometer, 0)} km
                    </span>
                  </li>
                ))}
              </ul>
              <Link to="/gate-passes" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
                <ListChecks className="h-4 w-4" /> {t('menu.entryExit')} →
              </Link>
            </>
          )}
        </ChartCard>

        <ChartCard title={t('scan.todayTitle')}>
          {today.loading ? (
            <Skeleton className="h-32 w-full" />
          ) : (d?.logs || []).length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{t('sec.noLogs')}</p>
          ) : (
            <>
              <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {d.logs.slice(0, 8).map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="block font-medium">{l.plate_number || l.pass_code || '—'}</span>
                      <span className="block text-xs text-slate-400">{formatDateTime(l.created_at)}</span>
                    </span>
                    <StatusBadge
                      status={l.result === 'valid' ? 'ok' : 'danger'}
                      label={
                        l.result === 'valid'
                          ? t(`gateEvent.${l.event}`)
                          : t(`gateReason.${l.reason}`, { defaultValue: l.reason || t('gateEvent.rejected') })
                      }
                    />
                  </li>
                ))}
              </ul>
              <Link to="/gate-history" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
                <History className="h-4 w-4" /> {t('menu.gateHistory')} →
              </Link>
            </>
          )}
        </ChartCard>
      </div>
    </>
  );
}