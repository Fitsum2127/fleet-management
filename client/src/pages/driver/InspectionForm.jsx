import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Camera, X, CheckCircle2, AlertTriangle, Loader2, ShieldAlert } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDate } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import FormField from '../../components/ui/FormField.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const DAY = 86400000;

function Form({ type, tripParam }) {
  const { t } = useTranslation();
  const toast = useToast();
  const checklist = useFetch('/inspections/checklist');
  const trips = useFetch('/trips/my', { params: { limit: 50 } });
  const me = useFetch('/drivers/me');

  const [tripId, setTripId] = useState('');
  const [tripInit, setTripInit] = useState(false);
  const [items, setItems] = useState({});
  const [odometer, setOdometer] = useState('');
  const [odoTouched, setOdoTouched] = useState(false);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);

  const list = checklist.data?.data || [];

  const eligible = useMemo(() => {
    const rows = trips.data?.data || [];
    const cutoff = Date.now() - 14 * DAY;
    return rows.filter((tr) => {
      if (type === 'pre_trip') return tr.status === 'scheduled' && !tr.pre_trip_done;
      if (tr.post_trip_done) return false;
      if (tr.status === 'in_progress') return true;
      return tr.status === 'completed' && new Date(`${tr.trip_date}T00:00:00`).getTime() >= cutoff;
    });
  }, [trips.data, type]);

  useEffect(() => {
    if (!list.length) return;
    setItems(Object.fromEntries(list.map((i) => [i.key, { result: 'ok', note: '', file: null }])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.length]);

  useEffect(() => {
    if (tripInit || !trips.data) return;
    const found = eligible.find((tr) => String(tr.id) === tripParam);
    setTripId(found ? String(found.id) : eligible[0] ? String(eligible[0].id) : '');
    setTripInit(true);
  }, [trips.data, eligible, tripParam, tripInit]);

  const selectedTrip = eligible.find((tr) => String(tr.id) === tripId) || null;
  const driver = me.data?.driver;
  const vehicleId = selectedTrip ? selectedTrip.vehicle_id : driver?.assigned_vehicle_id;
  const plate = selectedTrip ? selectedTrip.plate_number : driver?.vehicle_plate;

  useEffect(() => {
    if (odoTouched) return;
    setOdometer(selectedTrip ? String(selectedTrip.current_odometer ?? '') : '');
  }, [selectedTrip, odoTouched]);

  const setItem = (key, patch) => setItems((cur) => ({ ...cur, [key]: { ...cur[key], ...patch } }));
  const problems = list.filter((i) => items[i.key]?.result === 'problem');
  const failedCritical = problems.filter((i) => i.critical);
  const criticalNames = failedCritical.map((i) => t(`inspectionItem.${i.key}`)).join(', ');

  const pickPhoto = (key, file) => {
    if (file && file.size > 5 * 1024 * 1024) {
      toast.error(t('errors.fileTooLarge'));
      return;
    }
    setItem(key, { file });
  };

  const validate = () => {
    const e = {};
    if (!vehicleId) e.vehicle = t('insp.noVehicle');
    if (odometer !== '' && !/^\d+$/.test(odometer)) e.odometer = t('validation.invalid');
    list.forEach((i) => {
      const it = items[i.key];
      if (it?.result === 'problem' && !it.note.trim()) e[i.key] = t('insp.noteRequired');
    });
    return e;
  };

  const submit = async () => {
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('inspection_type', type);
      if (selectedTrip) fd.append('trip_id', String(selectedTrip.id));
      else fd.append('vehicle_id', String(vehicleId));
      if (odometer !== '') fd.append('odometer', odometer);
      if (notes.trim()) fd.append('notes', notes.trim());
      fd.append(
        'items',
        JSON.stringify(list.map((i) => ({ key: i.key, result: items[i.key].result, note: items[i.key].note.trim() || undefined })))
      );
      list.forEach((i) => {
        const it = items[i.key];
        if (it.result === 'problem' && it.file) fd.append(`photo_${i.key}`, it.file);
      });
      const { data } = await api.post('/inspections', fd);
      setResult(data);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setSaving(false);
      setConfirm(false);
    }
  };

  const prepare = () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error(t('insp.fixErrors'));
      return;
    }
    if (failedCritical.length) setConfirm(true);
    else submit();
  };

  if (checklist.error || me.error) {
    return <ErrorCard onRetry={() => { checklist.reload(); me.reload(); }} />;
  }
  if (checklist.loading || trips.loading || me.loading) return <Skeleton className="h-96 w-full" />;

  if (result) {
    const blocked = result.has_critical_failure;
    return (
      <>
        <PageHeader title={t(type === 'pre_trip' ? 'menu.preTrip' : 'menu.postTrip')} />
        <div className="card mx-auto max-w-xl p-8 text-center">
          {blocked ? <ShieldAlert className="mx-auto mb-3 h-14 w-14 text-red-500" /> : <CheckCircle2 className="mx-auto mb-3 h-14 w-14 text-emerald-500" />}
          <h2 className="text-xl font-semibold">{t(blocked ? 'insp.blockedTitle' : 'insp.doneTitle')}</h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {blocked
              ? t('insp.blockedText', { items: (result.failed_items || []).map((k) => t(`inspectionItem.${k}`)).join(', ') })
              : problems.length
                ? t('insp.doneProblems', { count: problems.length })
                : t('insp.doneOk')}
          </p>
          {blocked && result.work_order_id && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('insp.workOrderOpened')}</p>}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {selectedTrip && !blocked && (
              <Link to={`/trips/${selectedTrip.id}`} className="btn-primary">
                {t('insp.backToTrip')}
              </Link>
            )}
            <Link to="/dashboard" className="btn-secondary">
              {t('menu.dashboard')}
            </Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title={t(type === 'pre_trip' ? 'menu.preTrip' : 'menu.postTrip')} subtitle={t(`insp.subtitle.${type}`)} />

      <div className="mx-auto max-w-3xl space-y-5">
        <div className="card space-y-4 p-5">
          <FormField label={t('insp.trip')}>
            <select className="input !py-3" value={tripId} onChange={(e) => { setTripId(e.target.value); setOdoTouched(false); }}>
              {eligible.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.request_no} · {tr.destination} · {tr.plate_number} · {formatDate(tr.trip_date)}
                </option>
              ))}
              <option value="">{t('insp.noTrip')}</option>
            </select>
          </FormField>
          {eligible.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{t(`insp.noEligible.${type}`)}</p>}

          <p className="text-sm">
            <span className="text-slate-500 dark:text-slate-400">{t('insp.vehicle')}: </span>
            <strong>{plate || '—'}</strong>
          </p>
          {errors.vehicle && <p className="text-sm text-red-600">{errors.vehicle}</p>}

          <FormField label={t('insp.odometer')} error={errors.odometer}>
            <input
              className="input !py-3"
              inputMode="numeric"
              value={odometer}
              onChange={(e) => { setOdometer(e.target.value); setOdoTouched(true); }}
            />
          </FormField>
        </div>

        <div className="card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{t('insp.checklist')}</h2>
            <button
              type="button"
              className="btn-secondary !py-1.5"
              onClick={() => setItems(Object.fromEntries(list.map((i) => [i.key, { result: 'ok', note: '', file: null }])))}
            >
              <CheckCircle2 className="h-4 w-4" /> {t('insp.markAllOk')}
            </button>
          </div>

          <ul className="space-y-3">
            {list.map((i) => {
              const it = items[i.key] || { result: 'ok', note: '', file: null };
              const bad = it.result === 'problem';
              return (
                <li
                  key={i.key}
                  className={`rounded-xl border p-3 ${
                    bad ? 'border-red-300 bg-red-50 dark:border-red-500/40 dark:bg-red-500/10' : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="flex items-center gap-2 font-medium">
                      {t(`inspectionItem.${i.key}`)}
                      {i.critical && (
                        <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-700 dark:bg-red-500/20 dark:text-red-300">
                          {t('insp.badgeCritical')}
                        </span>
                      )}
                    </p>
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900/50">
                      <button
                        type="button"
                        onClick={() => setItem(i.key, { result: 'ok' })}
                        className={`min-h-11 rounded-md px-4 text-sm font-semibold transition ${
                          !bad ? 'bg-emerald-600 text-white shadow' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {t('insp.ok')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setItem(i.key, { result: 'problem' })}
                        className={`min-h-11 rounded-md px-4 text-sm font-semibold transition ${
                          bad ? 'bg-red-600 text-white shadow' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {t('insp.problem')}
                      </button>
                    </div>
                  </div>

                  {bad && (
                    <div className="mt-3 space-y-2">
                      <textarea
                        className="input"
                        rows={2}
                        maxLength={255}
                        placeholder={t('insp.describe')}
                        value={it.note}
                        onChange={(e) => setItem(i.key, { note: e.target.value })}
                      />
                      {errors[i.key] && <p className="text-xs text-red-600">{errors[i.key]}</p>}
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="btn-secondary cursor-pointer !py-1.5">
                          <Camera className="h-4 w-4" /> {t('insp.addPhoto')}
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={(e) => {
                              pickPhoto(i.key, e.target.files?.[0] || null);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {it.file && (
                          <span className="flex items-center gap-1 text-sm text-slate-600 dark:text-slate-300">
                            {it.file.name}
                            <button type="button" onClick={() => setItem(i.key, { file: null })} className="text-slate-400 hover:text-red-600">
                              <X className="h-4 w-4" />
                            </button>
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        {failedCritical.length > 0 && (
          <div className="flex gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            {t('insp.criticalWarning', { items: criticalNames })}
          </div>
        )}

        <div className="card p-5">
          <FormField label={t('insp.notes')}>
            <textarea className="input" rows={3} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
        </div>

        <button type="button" className="btn-primary w-full !py-3 text-base" onClick={prepare} disabled={saving}>
          {saving && <Loader2 className="h-5 w-5 animate-spin" />} {t('insp.submit')}
        </button>
      </div>

      <ConfirmDialog
        open={confirm}
        danger
        loading={saving}
        title={t('insp.confirmCriticalTitle')}
        message={t('insp.confirmCriticalMsg', { items: criticalNames })}
        confirmText={t('insp.submitAnyway')}
        onConfirm={submit}
        onCancel={() => setConfirm(false)}
      />
    </>
  );
}

export default function InspectionForm({ type: fixed }) {
  const [query] = useSearchParams();
  const type = fixed || (query.get('type') === 'post_trip' ? 'post_trip' : 'pre_trip');
  const tripParam = query.get('trip') || '';
  return <Form key={`${type}-${tripParam}`} type={type} tripParam={tripParam} />;
}