import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldAlert, ArrowLeft, Route } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDateTime, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import DetailGrid from '../../components/ui/DetailGrid.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

export default function InspectionDetails() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(`/inspections/${id}`);

  if (error && !data) return <ErrorCard onRetry={() => reload()} />;
  if (loading || !data) return <Skeleton className="h-96 w-full" />;

  const { inspection: i, items } = data;
  const canOpenTrip = i.trip_id && ['driver', 'system_admin', 'fleet_manager'].includes(user.role);

  const info = [
    { label: 'trip.vehicle', value: `${i.plate_number} · ${i.make} ${i.model}` },
    { label: 'trip.driver', value: i.driver_name },
    { label: 'common.type', value: t(`inspectionType.${i.inspection_type}`) },
    { label: 'common.date', value: formatDateTime(i.created_at) },
    { label: 'veh.col.odometer', value: i.odometer !== null ? `${num(i.odometer, 0)} km` : null },
    { label: 'insp.problems', value: i.problem_count },
    { label: 'common.notes', value: i.notes, span: 2 },
  ];

  return (
    <>
      <PageHeader
        title={t('insp.detail.title', { id: i.id })}
        subtitle={`${i.plate_number} · ${t(`inspectionType.${i.inspection_type}`)}`}
        actions={
          <>
            <Link to="/inspections" className="btn-secondary">
              <ArrowLeft className="h-4 w-4" /> {t('common.back')}
            </Link>
            {canOpenTrip && (
              <Link to={`/trips/${i.trip_id}`} className="btn-secondary">
                <Route className="h-4 w-4" /> {t('insp.detail.openTrip')}
              </Link>
            )}
          </>
        }
      />

      {i.has_critical_failure && (
        <div className="mb-6 flex gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
          <ShieldAlert className="h-5 w-5 shrink-0" /> {t('insp.detail.criticalBanner')}
        </div>
      )}

      <div className="card mb-6 p-5">
        <DetailGrid items={info} />
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 p-4 font-semibold dark:border-slate-700">{t('insp.detail.results')}</div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">{t('insp.detail.item')}</th>
                <th className="px-4 py-3">{t('insp.detail.result')}</th>
                <th className="px-4 py-3">{t('common.notes')}</th>
                <th className="px-4 py-3">{t('insp.detail.photo')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {items.map((it) => (
                <tr key={it.id} className={it.result === 'problem' ? 'bg-red-50/60 dark:bg-red-500/5' : ''}>
                  <td className="px-4 py-3 font-medium">
                    {t(`inspectionItem.${it.item_key}`, { defaultValue: it.item_key })}
                    {it.is_critical && (
                      <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-700 dark:bg-red-500/20 dark:text-red-300">
                        {t('insp.badgeCritical')}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={it.result === 'ok' ? 'ok' : 'danger'} label={t(it.result === 'ok' ? 'insp.ok' : 'insp.problem')} />
                  </td>
                  <td className="px-4 py-3">{it.note || <span className="text-slate-400">—</span>}</td>
                  <td className="px-4 py-3">
                    {it.photo ? (
                      <a href={it.photo} target="_blank" rel="noreferrer">
                        <img src={it.photo} alt="" className="h-12 w-12 rounded object-cover" />
                      </a>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}