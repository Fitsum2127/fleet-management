import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Siren, Loader2, AlertTriangle } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { formatDate, formatTime } from '../../utils/format.js';
import Modal from '../ui/Modal.jsx';
import DetailGrid from '../ui/DetailGrid.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import Skeleton from '../ui/Skeleton.jsx';

const pickDriver = (drivers, vehicle) => {
  if (!drivers.length) return '';
  const own = vehicle ? drivers.find((d) => d.assigned_vehicle_id === vehicle.id) : null;
  return String((own || drivers[0]).id);
};

export default function DispatchModal({ requestId, open, onClose, onDone }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [request, setRequest] = useState(null);
  const [avail, setAvail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [vehicleId, setVehicleId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [driverTouched, setDriverTouched] = useState(false);
  const [comment, setComment] = useState('');
  const [mode, setMode] = useState('assign');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !requestId) return undefined;
    let alive = true;
    setLoading(true);
    setFailed(false);
    setRequest(null);
    setAvail(null);
    setMode('assign');
    setReason('');
    setComment('');
    setDriverTouched(false);

    Promise.all([api.get(`/trip-requests/${requestId}`), api.get(`/trip-requests/${requestId}/availability`)])
      .then(([a, b]) => {
        if (!alive) return;
        setRequest(a.data.request);
        setAvail(b.data);
        const v = b.data.vehicles[0];
        setVehicleId(v ? String(v.id) : '');
        setDriverId(pickDriver(b.data.drivers, v));
      })
      .catch((err) => {
        if (!alive) return;
        setFailed(true);
        toast.error(getErrorMessage(err, t));
      })
      .finally(() => alive && setLoading(false));

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, requestId]);

  const chooseVehicle = (id) => {
    setVehicleId(id);
    if (!driverTouched && avail) {
      setDriverId(pickDriver(avail.drivers, avail.vehicles.find((v) => String(v.id) === id)));
    }
  };

  const assign = async () => {
    setBusy(true);
    try {
      await api.post(`/trip-requests/${requestId}/assign`, {
        vehicle_id: Number(vehicleId),
        driver_id: Number(driverId),
        comment: comment.trim() || undefined,
      });
      toast.success(t('trip.assigned'));
      if (onDone) onDone();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    if (!reason.trim()) {
      toast.error(t('errors.reasonRequired'));
      return;
    }
    setBusy(true);
    try {
      await api.post(`/trip-requests/${requestId}/reject`, { comment: reason.trim() });
      toast.success(t('trip.rejected'));
      if (onDone) onDone();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const summary = request
    ? [
        { label: 'trip.f.destination', value: request.destination },
        { label: 'trip.col.dates', value: `${formatDate(request.trip_date)} → ${formatDate(request.return_date)} · ${formatTime(request.departure_time)}` },
        { label: 'trip.d.passengers', value: request.passenger_count },
        { label: 'trip.col.requester', value: request.requester_name },
        { label: 'trip.f.purpose', value: request.purpose, span: 2 },
      ]
    : [];

  const ready = request && request.status === 'pending_fleet_manager';

  return (
    <Modal open={open} onClose={onClose} size="lg" title={t('trip.dispatch.title', { no: request?.request_no || '' })}>
      {loading && <Skeleton className="h-80 w-full" />}
      {failed && <p className="py-8 text-center text-sm text-slate-500">{t('common.loadFailed')}</p>}

      {request && avail && (
        <div className="space-y-5">
          {request.priority === 'emergency' && (
            <div className="flex items-center gap-2 rounded-lg bg-red-600 p-3 text-sm font-medium text-white">
              <Siren className="h-5 w-5" /> {t('trip.emergencyBanner')}
            </div>
          )}

          <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
            <div className="mb-3 flex items-center gap-2">
              <StatusBadge status={request.priority} />
              <StatusBadge status={request.status} />
            </div>
            <DetailGrid items={summary} />
          </div>

          {!ready ? (
            <div className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              <AlertTriangle className="h-5 w-5 shrink-0" /> {t('trip.dispatch.notPending')}
            </div>
          ) : mode === 'assign' ? (
            <>
              <div>
                <h3 className="mb-2 text-sm font-semibold">{t('trip.dispatch.vehicles')}</h3>
                {avail.vehicles.length === 0 ? (
                  <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                    {t('trip.dispatch.noVehicles', { count: request.passenger_count })}
                  </p>
                ) : (
                  <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
                    {avail.vehicles.map((v) => {
                      const on = String(v.id) === vehicleId;
                      return (
                        <label
                          key={v.id}
                          className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm ${
                            on ? 'border-primary bg-blue-50 dark:border-blue-400 dark:bg-blue-500/10' : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <input type="radio" name="vehicle" checked={on} onChange={() => chooseVehicle(String(v.id))} />
                          <span className="min-w-0 flex-1">
                            <span className="font-medium">{v.plate_number}</span> · {v.make} {v.model}
                            <span className="block text-xs text-slate-500 dark:text-slate-400">
                              {t(`vehicleType.${v.vehicle_type}`)} · {t('trip.dispatch.seats', { count: v.seats })} · {t(`fuelType.${v.fuel_type}`)}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold">{t('trip.dispatch.drivers')}</h3>
                {avail.drivers.length === 0 ? (
                  <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                    {t('trip.dispatch.noDrivers')}
                  </p>
                ) : (
                  <select
                    className="input"
                    value={driverId}
                    onChange={(e) => {
                      setDriverTouched(true);
                      setDriverId(e.target.value);
                    }}
                  >
                    {avail.drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name} · {d.license_grade || d.license_number}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="label" htmlFor="dispatch-comment">
                  {t('trip.dispatch.comment')}
                </label>
                <input id="dispatch-comment" className="input" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
              </div>

              <div className="flex flex-wrap justify-between gap-2">
                <button type="button" className="btn-secondary text-red-600" onClick={() => setMode('reject')} disabled={busy}>
                  {t('trip.dispatch.rejectInstead')}
                </button>
                <div className="flex gap-2">
                  <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
                    {t('common.cancel')}
                  </button>
                  <button type="button" className="btn-primary" onClick={assign} disabled={busy || !vehicleId || !driverId}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />} {t('trip.dispatch.assign')}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="label" htmlFor="reject-reason">
                  {t('common.reason')} <span className="text-red-600">*</span>
                </label>
                <textarea id="reject-reason" className="input" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-secondary" onClick={() => setMode('assign')} disabled={busy}>
                  {t('common.back')}
                </button>
                <button type="button" className="btn-danger" onClick={reject} disabled={busy}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />} {t('trip.reject')}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}