import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera, CameraOff, ImageUp, CheckCircle2, XCircle, Loader2, LogOut, LogIn, Keyboard, ArrowRight, TriangleAlert,
} from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDateTime, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import DetailGrid from '../../components/ui/DetailGrid.jsx';
import FormField from '../../components/ui/FormField.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';

const READER_ID = 'gate-reader';

function decodeToken(token) {
  try {
    const part = token.split('.')[1];
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const payload = JSON.parse(atob(base64));
    return payload.typ === 'gate_pass' && payload.code ? payload : null;
  } catch {
    return null;
  }
}

function signal(ok) {
  try {
    navigator.vibrate?.(ok ? 120 : [200, 100, 200]);
  } catch {
    /* ignore */
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = ok ? 880 : 220;
    gain.gain.value = 0.15;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, ok ? 150 : 400);
  } catch {
    /* ignore */
  }
}

export default function GateScanner() {
  const { t } = useTranslation();
  const toast = useToast();
  const today = useFetch('/gate/today', { refreshMs: 20000 });

  const [step, setStep] = useState('scan');
  const [camera, setCamera] = useState('off');
  const [cameraError, setCameraError] = useState('');
  const [manual, setManual] = useState('');
  const [token, setToken] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewState, setPreviewState] = useState('idle');
  const [systemOdo, setSystemOdo] = useState(null);
  const [odometer, setOdometer] = useState('');
  const [odoError, setOdoError] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);

  const scannerRef = useRef(null);
  const lockRef = useRef(false);
  const handleRef = useRef(null);

  const stopCamera = useCallback(async () => {
    const s = scannerRef.current;
    scannerRef.current = null;
    if (s) {
      try {
        await s.stop();
      } catch {
        /* not running */
      }
      try {
        s.clear();
      } catch {
        /* ignore */
      }
    }
    setCamera('off');
  }, []);

  useEffect(
    () => () => {
      stopCamera();
    },
    [stopCamera]
  );

  const startCamera = async () => {
    setCameraError('');
    setCamera('starting');
    await new Promise((r) => setTimeout(r, 60));
    try {
      const s = new Html5Qrcode(READER_ID);
      scannerRef.current = s;
      await s.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (text) => handleRef.current && handleRef.current(text),
        () => {}
      );
      setCamera('on');
    } catch {
      scannerRef.current = null;
      setCamera('off');
      setCameraError(t('scan.cameraError'));
    }
  };

  const sendScan = async (tok, odo) => {
    setSending(true);
    try {
      const { data } = await api.post('/gate/scan', { token: tok, odometer: odo });
      setResult(data);
      setStep('result');
      signal(data.valid);
      today.reload(true);
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err, t));
      return false;
    } finally {
      setSending(false);
    }
  };

  const handleToken = async (raw) => {
    if (lockRef.current) return;
    lockRef.current = true;
    await stopCamera();

    const text = String(raw || '').trim();
    const payload = decodeToken(text);

    if (!payload) {
      const ok = await sendScan(text, 0);
      if (!ok) lockRef.current = false;
      return;
    }

    setToken(text);
    setOdometer('');
    setOdoError('');
    setPreview(null);
    setSystemOdo(null);
    setPreviewState('loading');
    setStep('confirm');

    try {
      const { data } = await api.get('/gate/passes', { params: { q: payload.code, limit: 5 } });
      const found = (data.data || []).find((p) => p.code === payload.code) || null;
      setPreview(found);
      setPreviewState(found ? 'found' : 'missing');
      if (found) {
        try {
          const v = await api.get('/vehicles', { params: { q: found.plate_number, limit: 5 } });
          const veh = (v.data.data || []).find((x) => x.plate_number === found.plate_number);
          if (veh) {
            setSystemOdo(Number(veh.current_odometer));
            if (found.status === 'active') setOdometer(String(veh.current_odometer));
          }
        } catch {
          /* optional */
        }
      }
    } catch {
      setPreviewState('missing');
    }
  };
  handleRef.current = handleToken;

  const confirm = async () => {
    if (!/^\d+$/.test(odometer)) {
      setOdoError(t('validation.invalid'));
      return;
    }
    setOdoError('');
    await sendScan(token, Number(odometer));
  };

  const reset = () => {
    lockRef.current = false;
    setStep('scan');
    setToken('');
    setPreview(null);
    setPreviewState('idle');
    setSystemOdo(null);
    setOdometer('');
    setOdoError('');
    setResult(null);
    setManual('');
  };

  const scanImage = async (file) => {
    if (!file) return;
    await stopCamera();
    try {
      const s = new Html5Qrcode(READER_ID);
      const text = await s.scanFile(file, false);
      try {
        s.clear();
      } catch {
        /* ignore */
      }
      handleToken(text);
    } catch {
      toast.error(t('scan.noQrInImage'));
    }
  };

  const expected = preview ? (preview.status === 'active' ? 'exit' : preview.status === 'exited' ? 'entry' : null) : null;
  const d = today.data;
  const p = result?.pass;
  const resultOk = !!result?.valid;

  const previewItems = preview
    ? [
        { label: 'scan.d.vehicle', value: `${preview.plate_number} · ${preview.make} ${preview.model}` },
        { label: 'scan.d.driver', value: preview.driver_name },
        { label: 'scan.d.trip', value: `${preview.request_no} · ${preview.destination}` },
        { label: 'scan.d.passengers', value: preview.passenger_count },
      ]
    : [];

  return (
    <>
      <PageHeader title={t('menu.gatePass')} subtitle={t('scan.subtitle')} />

      <div className="mx-auto max-w-xl space-y-5">
        <div id={READER_ID} className={camera === 'off' || step !== 'scan' ? 'h-0 overflow-hidden' : 'overflow-hidden rounded-xl bg-slate-900'} />

        {step === 'scan' && (
          <div className="card space-y-4 p-5">
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('scan.cameraHint')}</p>

            {camera === 'off' ? (
              <button type="button" className="btn-primary w-full !py-4 text-lg" onClick={startCamera}>
                <Camera className="h-6 w-6" /> {t('scan.startCamera')}
              </button>
            ) : (
              <button type="button" className="btn-secondary w-full !py-3" onClick={stopCamera}>
                <CameraOff className="h-5 w-5" /> {t('scan.stopCamera')}
              </button>
            )}
            {camera === 'starting' && (
              <p className="flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> {t('scan.starting')}
              </p>
            )}
            {cameraError && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">{cameraError}</p>}

            <label className="btn-secondary w-full cursor-pointer !py-3">
              <ImageUp className="h-5 w-5" /> {t('scan.fromImage')}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  scanImage(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>

            <div className="border-t border-slate-200 pt-4 dark:border-slate-700">
              <p className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Keyboard className="h-4 w-4" /> {t('scan.manualTitle')}
              </p>
              <textarea className="input" rows={2} value={manual} onChange={(e) => setManual(e.target.value)} placeholder={t('scan.manualHint')} />
              <button type="button" className="btn-secondary mt-2" disabled={!manual.trim() || sending} onClick={() => handleToken(manual)}>
                {sending && <Loader2 className="h-4 w-4 animate-spin" />} {t('scan.manualButton')} <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 'confirm' && (
          <div className="card space-y-4 p-5">
            <h2 className="text-lg font-semibold">{t('scan.confirmTitle')}</h2>

            {previewState === 'loading' && <Skeleton className="h-28 w-full" />}

            {expected && (
              <div
                className={`flex items-center gap-3 rounded-xl p-3 text-base font-semibold ${
                  expected === 'exit'
                    ? 'bg-blue-50 text-blue-800 dark:bg-blue-500/10 dark:text-blue-200'
                    : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200'
                }`}
              >
                {expected === 'exit' ? <LogOut className="h-6 w-6" /> : <LogIn className="h-6 w-6" />}
                {t(`scan.expected.${expected}`)}
              </div>
            )}

            {preview && (
              <>
                <DetailGrid items={previewItems} />
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-slate-500 dark:text-slate-400">{t('common.status')}:</span> <StatusBadge status={preview.status} />
                </div>
                {!expected && (
                  <p className="flex gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200">
                    <TriangleAlert className="h-5 w-5 shrink-0" /> {t('scan.notUsable', { status: t(`status.${preview.status}`) })}
                  </p>
                )}
              </>
            )}

            {previewState === 'missing' && (
              <p className="flex gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200">
                <TriangleAlert className="h-5 w-5 shrink-0" /> {t('scan.missing')}
              </p>
            )}

            <FormField
              label={t('scan.odometer')}
              error={odoError}
              required
              hint={
                expected === 'entry' && preview?.exit_odometer !== null && preview?.exit_odometer !== undefined
                  ? t('scan.odoMin', { km: num(preview.exit_odometer, 0) })
                  : systemOdo !== null
                    ? t('scan.odoSystem', { km: num(systemOdo, 0) })
                    : t('scan.odoHint')
              }
            >
              <input
                className="input !py-4 !text-2xl"
                inputMode="numeric"
                autoFocus
                value={odometer}
                onChange={(e) => setOdometer(e.target.value.replace(/[^\d]/g, ''))}
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <button type="button" className="btn-secondary !py-4" onClick={reset} disabled={sending}>
                {t('scan.cancel')}
              </button>
              <button type="button" className="btn-primary !py-4 text-base" onClick={confirm} disabled={sending || previewState === 'loading'}>
                {sending && <Loader2 className="h-5 w-5 animate-spin" />} {t('scan.confirm')}
              </button>
            </div>
          </div>
        )}

        {step === 'result' && result && (
          <div className={`overflow-hidden rounded-2xl text-white shadow-lg ${resultOk ? 'bg-emerald-600' : 'bg-red-600'}`}>
            <div className="flex flex-col items-center px-6 py-10 text-center">
              {resultOk ? <CheckCircle2 className="h-24 w-24" /> : <XCircle className="h-24 w-24" />}
              <h2 className="mt-4 text-3xl font-extrabold tracking-wide">
                {resultOk ? t(`scan.result.${result.event}`) : t('scan.result.invalid')}
              </h2>
              {!resultOk && <p className="mt-2 text-lg">{t(`gateReason.${result.reason}`, { defaultValue: result.reason })}</p>}
              {p && (
                <div className="mt-6 w-full space-y-1 rounded-xl bg-black/20 p-4 text-left text-base">
                  <p>
                    <span className="opacity-75">{t('scan.d.vehicle')}: </span>
                    <strong>
                      {p.plate_number} · {p.make} {p.model}
                    </strong>
                  </p>
                  <p>
                    <span className="opacity-75">{t('scan.d.driver')}: </span>
                    <strong>{p.driver_name}</strong>
                  </p>
                  <p>
                    <span className="opacity-75">{t('scan.d.trip')}: </span>
                    <strong>
                      {p.request_no} · {p.destination}
                    </strong>
                  </p>
                  <p>
                    <span className="opacity-75">{t('scan.d.passengers')}: </span>
                    <strong>{p.passenger_count}</strong>
                  </p>
                  {resultOk && result.event === 'exit' && (
                    <p>
                      <span className="opacity-75">{t('scan.d.exit')}: </span>
                      <strong>
                        {formatDateTime(p.exit_time)} · {num(p.exit_odometer, 0)} km
                      </strong>
                    </p>
                  )}
                  {resultOk && result.event === 'entry' && (
                    <p>
                      <span className="opacity-75">{t('scan.d.entry')}: </span>
                      <strong>
                        {formatDateTime(p.entry_time)} · {num(p.entry_odometer, 0)} km
                      </strong>
                    </p>
                  )}
                </div>
              )}
            </div>
            <button type="button" className="w-full bg-black/25 py-5 text-lg font-bold hover:bg-black/35" onClick={reset}>
              {t('scan.next')}
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <StatCard loading={today.loading} title={t('sec.stat.exits')} value={d?.exits} icon={LogOut} color="blue" />
          <StatCard loading={today.loading} title={t('sec.stat.entries')} value={d?.entries} icon={LogIn} color="green" />
          <StatCard loading={today.loading} title={t('sec.stat.rejected')} value={d?.rejected} icon={XCircle} color="red" />
          <StatCard loading={today.loading} title={t('sec.stat.out')} value={d?.vehicles_out} icon={TriangleAlert} color="amber" />
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 p-4 font-semibold dark:border-slate-700">{t('scan.todayTitle')}</div>
          {(d?.logs || []).length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-400">{t('sec.noLogs')}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {d.logs.slice(0, 8).map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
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
          )}
        </div>
      </div>
    </>
  );
}