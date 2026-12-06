import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Play, Flag, MapPin, FileText, ClipboardCheck, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDate, formatDateTime, formatTime, money, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import DetailGrid from '../../components/ui/DetailGrid.jsx';
import ActionButton from '../../components/ui/ActionButton.jsx';
import GatePassCard from '../../components/ui/GatePassCard.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const STAFF = ['system_admin', 'fleet_manager'];

export default function TripDetails() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(`/trips/${id}`);

  if (error && !data) return <ErrorCard onRetry={() => reload()} />;
  if (loading || !data) return <Skeleton className="h-96 w-full" />;

  const { trip: tr, inspections, per_diem: diem } = data;
  const staff = STAFF.includes(user.role);
  const driver = user.role === 'driver';
  const refresh = () => reload(true);

  const info = [
    { label: 'trip.f.destination', value: tr.destination },
    { label: 'trip.f.origin', value: tr.origin },
    { label: 'trip.f.purpose', value: tr.purpose, span: 2 },
    { label: 'trip.col.dates', value: `${formatDate(tr.trip_date)} → ${formatDate(tr.return_date)} · ${formatTime(tr.departure_time)}` },
    { label: 'trip.d.passengers', value: tr.passengers ?? tr.passenger_count },
    { label: 'trip.col.requester', value: tr.requester_name },
    { label: 'common.phone', value: tr.requester_phone },
    { label: 'trip.vehicle', value: `${tr.plate_number} · ${tr.make} ${tr.model}` },
    { label: 'trip.driver', value: tr.driver_name },
    { label: 'trip.f.names', value: tr.passenger_names, span: 2 },
  ];

  const progress = [
    { label: 'trip.td.startTime', value: tr.start_time ? formatDateTime(tr.start_time) : null },
    { label: 'trip.td.endTime', value: tr.end_time ? formatDateTime(tr.end_time) : null },
    { label: 'trip.td.odoStart', value: tr.start_odometer !== null ? `${num(tr.start_odometer, 0)} km` : null },
    { label: 'trip.td.odoEnd', value: tr.end_odometer !== null ? `${num(tr.end_odometer, 0)} km` : null },
    { label: 'trip.td.distance', value: tr.distance !== null ? `${num(tr.distance, 0)} km` : null },
    { label: 'common.notes', value: tr.notes, span: 2 },
  ];

  return (
    <>
      <PageHeader
        title={tr.request_no}
        subtitle={tr.destination}
        actions={
          <>
            {staff && tr.status !== 'scheduled' && (
              <Link to={`/tracking?trip=${tr.id}`} className="btn-secondary">
                <MapPin className="h-4 w-4" /> {t('trip.td.routeHistory')}
              </Link>
            )}
            {(staff || driver) && (
              <Link to={staff ? `/trip-requests/${tr.request_id}` : '/trips'} className={staff ? 'btn-secondary' : 'hidden'}>
                <FileText className="h-4 w-4" /> {t('trip.td.viewRequest')}
              </Link>
            )}

            {driver && tr.status === 'scheduled' && tr.pre_trip_done && (
              <ActionButton
                row={tr}
                onDone={refresh}
                action={{
                  key: 'start',
                  label: 'trip.td.start',
                  icon: Play,
                  variant: 'success',
                  success: 'trip.td.started',
                  form: {
                    title: 'trip.td.startTitle', size: 'sm', columns: 1, submitLabel: 'trip.td.start',
                    initial: (row) => ({ odometer: row.current_odometer }),
                    fields: [{ name: 'odometer', label: 'trip.td.startOdometer', type: 'number', min: 0, step: 1, required: true }],
                  },
                  request: (row, values) => ({ method: 'post', url: `/trips/${row.id}/start`, data: { odometer: values.odometer } }),
                }}
              />
            )}

            {driver && tr.status === 'in_progress' && (
              <ActionButton
                row={tr}
                onDone={refresh}
                action={{
                  key: 'complete',
                  label: 'trip.td.complete',
                  icon: Flag,
                  variant: 'primary',
                  success: 'trip.td.completedMsg',
                  form: {
                    title: 'trip.td.completeTitle', size: 'sm', columns: 1, submitLabel: 'trip.td.complete',
                    fields: [
                      { name: 'end_odometer', label: 'trip.td.endOdometer', type: 'number', min: tr.start_odometer || 0, step: 1, required: true },
                      { name: 'passengers', label: 'trip.td.passengersActual', type: 'number', min: 0, step: 1 },
                      { name: 'notes', label: 'common.notes', type: 'textarea', maxLength: 500 },
                    ],
                  },
                  request: (row, values) => ({ method: 'post', url: `/trips/${row.id}/complete`, data: values }),
                }}
              />
            )}
          </>
        }
      />

      {driver && tr.status === 'scheduled' && !tr.pre_trip_done && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span className="flex-1">{t('trip.td.needPre')}</span>
          <Link to={`/inspections/new?type=pre_trip&trip=${tr.id}`} className="btn-primary">
            <ClipboardCheck className="h-4 w-4" /> {t('trip.td.doPre')}
          </Link>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">{t('trip.section.details')}</h2>
              <StatusBadge status={tr.status} />
            </div>
            <DetailGrid items={info} />
          </div>

          <div className="card p-5">
            <h2 className="mb-4 font-semibold">{t('trip.td.progress')}</h2>
            <DetailGrid items={progress} />
          </div>

          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 p-4 font-semibold dark:border-slate-700">{t('trip.td.inspections')}</div>
            {inspections.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-400">{t('trip.td.noInspections')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">{t('common.type')}</th>
                      <th className="px-4 py-3">{t('trip.td.problems')}</th>
                      <th className="px-4 py-3">{t('trip.td.critical')}</th>
                      <th className="px-4 py-3">{t('common.date')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {inspections.map((i) => (
                      <tr key={i.id}>
                        <td className="px-4 py-3">{t(`inspectionType.${i.inspection_type}`)}</td>
                        <td className="px-4 py-3">{i.problem_count}</td>
                        <td className="px-4 py-3">
                          {i.has_critical_failure ? <StatusBadge status="danger" label={t('common.yes')} /> : <span className="text-slate-400">{t('common.no')}</span>}
                        </td>
                        <td className="px-4 py-3">{formatDateTime(i.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <GatePassCard tripId={tr.id} canRevoke={staff} />

          {diem && (
            <div className="card p-5">
              <h2 className="mb-4 font-semibold">{t('trip.td.perDiem')}</h2>
              <DetailGrid
                columns={1}
                items={[
                  { label: 'trip.td.days', value: num(diem.days, 1) },
                  { label: 'trip.td.rate', value: money(diem.rate) },
                  { label: 'common.amount', value: money(diem.amount) },
                  { label: 'common.status', value: <StatusBadge status={diem.status} /> },
                ]}
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
}