import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, X, Truck, Undo2, Pencil, Ban, Siren } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDate, formatDateTime, formatTime, num } from '../../utils/format.js';
import { localName } from '../../utils/helpers.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import DetailGrid from '../../components/ui/DetailGrid.jsx';
import Timeline from '../../components/ui/Timeline.jsx';
import ActionButton from '../../components/ui/ActionButton.jsx';
import GatePassCard from '../../components/ui/GatePassCard.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';
import DispatchModal from '../../components/trips/DispatchModal.jsx';

const STAFF = ['system_admin', 'fleet_manager'];
const RESET_NOTES = ['timeline.unassigned', 'timeline.vehicleFailed', 'timeline.vehicleMaintenance'];

function buildSteps(request, timeline, t) {
  const steps = timeline.map((a) => {
    const who = a.approver_name || '';
    const note = a.comment ? t(a.comment, { defaultValue: a.comment }) : null;
    const time = formatDateTime(a.created_at);

    if (a.stage === 'submitted') return { title: t('trip.tl.submitted'), subtitle: who, time, state: 'done' };
    if (a.stage === 'department_head') {
      if (a.decision === 'rejected') return { title: t('trip.tl.headRejected'), subtitle: who, note, time, state: 'rejected' };
      return { title: t('trip.tl.headApproved'), subtitle: who || t('trip.tl.system'), note, time, state: 'done' };
    }
    if (a.decision === 'assigned') return { title: t('trip.tl.assigned'), subtitle: who, note, time, state: 'done' };
    if (a.decision === 'rejected') {
      if (RESET_NOTES.includes(a.comment)) return { title: t('trip.tl.reassign'), subtitle: who, note, time, state: 'pending' };
      return { title: t('trip.tl.fmRejected'), subtitle: who, note, time, state: 'rejected' };
    }
    return { title: t('trip.tl.pooled'), subtitle: who, note, time, state: 'info' };
  });

  const next = {
    pending_dept_head: { title: t('trip.tl.awaitingHead'), state: 'pending' },
    pending_fleet_manager: { title: t('trip.tl.awaitingFleet'), state: 'pending' },
    assigned: { title: t('trip.tl.awaitingTrip'), state: 'pending' },
    in_progress: { title: t('trip.tl.inProgress'), state: 'info' },
    completed: { title: t('trip.tl.completed'), state: 'done' },
    cancelled: { title: t('trip.tl.cancelled'), state: 'rejected' },
  }[request.status];
  if (next) steps.push(next);
  return steps;
}

export default function TripRequestDetails() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(`/trip-requests/${id}`);
  const [dispatchOpen, setDispatchOpen] = useState(false);

  if (error && !data) return <ErrorCard onRetry={() => reload()} />;
  if (loading || !data) return <Skeleton className="h-96 w-full" />;

  const { request: r, timeline, trip, pooled, permissions: perm } = data;
  const staff = STAFF.includes(user.role);
  const refresh = () => reload(true);
  const showPass = trip && ['assigned', 'in_progress', 'completed'].includes(r.status);

  const details = [
    { label: 'trip.f.destination', value: r.destination },
    { label: 'trip.f.origin', value: r.origin },
    { label: 'trip.f.purpose', value: r.purpose, span: 2 },
    { label: 'trip.f.tripDate', value: formatDate(r.trip_date) },
    { label: 'trip.f.returnDate', value: formatDate(r.return_date) },
    { label: 'trip.f.departure', value: formatTime(r.departure_time) },
    { label: 'trip.f.returnTime', value: r.return_time ? formatTime(r.return_time) : null },
    { label: 'trip.d.passengers', value: r.passenger_count },
    { label: 'trip.f.type', value: t(`tripType.${r.trip_type}`) },
    { label: 'trip.f.km', value: r.estimated_km ? `${num(r.estimated_km, 0)} km` : null },
    { label: 'common.priority', value: <StatusBadge status={r.priority} /> },
    { label: 'trip.col.requester', value: r.requester_name },
    { label: 'common.phone', value: r.requester_phone },
    { label: 'common.department', value: localName(r, 'department_name', i18n.language) },
    { label: 'trip.f.names', value: r.passenger_names, span: 2 },
    ...(r.rejection_reason ? [{ label: 'trip.d.reason', value: r.rejection_reason, span: 2 }] : []),
  ];

  return (
    <>
      <PageHeader
        title={r.request_no}
        subtitle={r.destination}
        actions={
          <>
            {perm.can_dept_decide && (
              <>
                <ActionButton
                  row={r}
                  onDone={refresh}
                  action={{
                    key: 'approve',
                    label: 'trip.approve',
                    icon: Check,
                    variant: 'success',
                    confirm: { title: 'trip.approveTitle', message: 'trip.approveMsg', params: { no: r.request_no } },
                    request: () => ({ method: 'post', url: `/trip-requests/${id}/dept-decision`, data: { decision: 'approve' } }),
                    success: 'trip.approved',
                  }}
                />
                <ActionButton
                  row={r}
                  onDone={refresh}
                  action={{
                    key: 'reject',
                    label: 'trip.reject',
                    icon: X,
                    variant: 'danger',
                    form: {
                      title: 'trip.rejectTitle', size: 'sm', columns: 1, submitLabel: 'trip.reject',
                      fields: [{ name: 'comment', label: 'common.reason', type: 'textarea', required: true, maxLength: 500 }],
                    },
                    request: (row, values) => ({
                      method: 'post',
                      url: `/trip-requests/${id}/dept-decision`,
                      data: { decision: 'reject', comment: values.comment },
                    }),
                    success: 'trip.rejected',
                  }}
                />
              </>
            )}

            {perm.can_assign && (
              <button type="button" className="btn-primary" onClick={() => setDispatchOpen(true)}>
                <Truck className="h-4 w-4" /> {t('trip.assign')}
              </button>
            )}

            {perm.can_unassign && (
              <ActionButton
                row={r}
                onDone={refresh}
                action={{
                  key: 'unassign',
                  label: 'trip.unassign',
                  icon: Undo2,
                  variant: 'secondary',
                  confirm: { title: 'trip.unassign', message: 'trip.unassignMsg' },
                  request: () => ({ method: 'post', url: `/trip-requests/${id}/unassign` }),
                  success: 'trip.unassigned',
                }}
              />
            )}

            {perm.can_edit && (
              <Link to={`/trip-requests/${id}/edit`} className="btn-secondary">
                <Pencil className="h-4 w-4" /> {t('common.edit')}
              </Link>
            )}

            {perm.can_cancel && (
              <ActionButton
                row={r}
                onDone={refresh}
                action={{
                  key: 'cancel',
                  label: 'trip.cancel',
                  icon: Ban,
                  variant: 'danger',
                  form: {
                    title: 'trip.cancelTitle', size: 'sm', columns: 1, submitLabel: 'common.confirm',
                    fields: [{ name: 'comment', label: 'trip.cancelNote', type: 'textarea', maxLength: 500 }],
                  },
                  request: (row, values) => ({ method: 'post', url: `/trip-requests/${id}/cancel`, data: { comment: values.comment } }),
                  success: 'trip.cancelled',
                }}
              />
            )}
          </>
        }
      />

      {r.priority === 'emergency' && (
        <div className="mb-6 flex items-center gap-3 rounded-xl bg-red-600 p-4 text-white shadow">
          <Siren className="h-6 w-6 shrink-0 animate-pulse" />
          <span className="font-semibold">{t('trip.emergencyBanner')}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{t('trip.section.details')}</h2>
              <StatusBadge status={r.status} />
            </div>
            <DetailGrid items={details} />
          </div>

          {pooled.length > 0 && (
            <div className="card p-5">
              <h2 className="mb-1 font-semibold">{t('trip.section.pooled')}</h2>
              <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{t('trip.pooledNote')}</p>
              <ul className="space-y-2">
                {pooled.map((p) => (
                  <li key={p.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
                    <span>
                      <Link to={`/trip-requests/${p.id}`} className="font-medium text-blue-700 hover:underline dark:text-blue-400">
                        {p.request_no}
                      </Link>{' '}
                      · {p.requester_name} · {t('pool.passengers', { count: p.passenger_count })}
                    </span>
                    <StatusBadge status={p.status} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {showPass && <GatePassCard tripId={trip.id} canRevoke={staff} />}
        </div>

        <div className="space-y-6">
          <div className="card p-5">
            <h2 className="mb-4 font-semibold">{t('trip.section.timeline')}</h2>
            <Timeline items={buildSteps(r, timeline, t)} />
          </div>

          <div className="card p-5">
            <h2 className="mb-4 font-semibold">{t('trip.section.assignment')}</h2>
            {r.plate_number ? (
              <DetailGrid
                columns={1}
                items={[
                  {
                    label: 'trip.vehicle',
                    value: staff ? (
                      <Link to={`/vehicles/${r.vehicle_id}`} className="text-blue-700 hover:underline dark:text-blue-400">
                        {r.plate_number} · {r.vehicle_make} {r.vehicle_model}
                      </Link>
                    ) : (
                      `${r.plate_number} · ${r.vehicle_make} ${r.vehicle_model}`
                    ),
                  },
                  {
                    label: 'trip.driver',
                    value: staff && r.driver_id ? (
                      <Link to={`/drivers/${r.driver_id}`} className="text-blue-700 hover:underline dark:text-blue-400">
                        {r.driver_name}
                      </Link>
                    ) : (
                      r.driver_name
                    ),
                  },
                  ...(trip && (staff || user.role === 'driver')
                    ? [
                        {
                          label: 'trip.openTrip',
                          value: (
                            <Link to={`/trips/${trip.id}`} className="text-blue-700 hover:underline dark:text-blue-400">
                              #{trip.id} · <StatusBadge status={trip.status} />
                            </Link>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            ) : (
              <p className="text-sm text-slate-400">{t('trip.noAssignment')}</p>
            )}
          </div>
        </div>
      </div>

      <DispatchModal requestId={Number(id)} open={dispatchOpen} onClose={() => setDispatchOpen(false)} onDone={refresh} />
    </>
  );
}