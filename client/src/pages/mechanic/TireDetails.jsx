import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useLookups } from '../../hooks/useLookups.js';
import { formatDate, formatDateTime, money, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import DetailGrid from '../../components/ui/DetailGrid.jsx';
import ActionButton from '../../components/ui/ActionButton.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';
import { TireAlerts, tireActions } from './tireShared.jsx';

export default function TireDetails() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(`/tires/${id}`);
  const { options } = useLookups(['vehicles']);

  if (error && !data) return <ErrorCard onRetry={() => reload()} />;
  if (loading || !data) return <Skeleton className="h-96 w-full" />;

  const { tire: tr, history } = data;

  const info = [
    { label: 'tire.f.brand', value: tr.brand },
    { label: 'tire.f.size', value: tr.size },
    { label: 'tire.f.purchaseDate', value: formatDate(tr.purchase_date) },
    { label: 'tire.f.cost', value: money(tr.cost) },
    {
      label: 'tire.d.vehicle',
      value: tr.vehicle_id ? (
        <Link to={`/vehicles/${tr.vehicle_id}`} className="text-blue-700 hover:underline dark:text-blue-400">
          {tr.plate_number}
        </Link>
      ) : null,
    },
    { label: 'tire.position', value: tr.position ? t(`position.${tr.position}`) : null },
    { label: 'tire.d.mountedOdo', value: tr.mounted_odometer !== null ? `${num(tr.mounted_odometer, 0)} km` : null },
    { label: 'tire.d.totalKm', value: `${num(tr.total_km, 0)} km` },
    { label: 'tire.d.sinceRotation', value: tr.status === 'mounted' ? `${num(tr.km_since_rotation, 0)} km` : null },
    { label: 'tire.f.tread', value: tr.tread_depth_mm !== null ? `${num(tr.tread_depth_mm, 1)} mm` : null },
    { label: 'tire.col.alerts', value: <TireAlerts tire={tr} t={t} /> },
  ];

  return (
    <>
      <PageHeader
        title={tr.serial_number}
        subtitle={[tr.brand, tr.size].filter(Boolean).join(' · ')}
        actions={
          <>
            <Link to="/tires" className="btn-secondary">
              <ArrowLeft className="h-4 w-4" /> {t('common.back')}
            </Link>
            {tireActions
              .filter((a) => !a.show || a.show(tr, user))
              .map((a) => (
                <ActionButton key={a.key} action={{ ...a, iconOnly: false }} row={tr} onDone={() => reload(true)} options={options} />
              ))}
          </>
        }
      />

      <div className="card mb-6 p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold">{t('tire.d.title')}</h2>
          <StatusBadge status={tr.status} />
        </div>
        <DetailGrid items={info} columns={3} />
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 p-4 font-semibold dark:border-slate-700">{t('tire.history')}</div>
        {history.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">{t('tire.noHistory')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">{t('common.date')}</th>
                  <th className="px-4 py-3">{t('tire.col.action')}</th>
                  <th className="px-4 py-3">{t('tire.vehicle')}</th>
                  <th className="px-4 py-3">{t('tire.position')}</th>
                  <th className="px-4 py-3">{t('tire.odometer')}</th>
                  <th className="px-4 py-3">{t('tire.col.user')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="whitespace-nowrap px-4 py-3">{formatDateTime(h.created_at)}</td>
                    <td className="px-4 py-3">{t(`tire.action.${h.action}`)}</td>
                    <td className="px-4 py-3">{h.plate_number || '—'}</td>
                    <td className="px-4 py-3">{h.position ? t(`position.${h.position}`, { defaultValue: h.position }) : '—'}</td>
                    <td className="px-4 py-3">{h.odometer !== null ? `${num(h.odometer, 0)} km` : '—'}</td>
                    <td className="px-4 py-3">{h.user_name || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}