import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { Printer, Ban, Copy } from 'lucide-react';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDateTime, num } from '../../utils/format.js';
import StatusBadge from './StatusBadge.jsx';
import DetailGrid from './DetailGrid.jsx';
import ActionButton from './ActionButton.jsx';
import Skeleton from './Skeleton.jsx';

export default function GatePassCard({ tripId, canRevoke = false }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(`/gate/passes/trip/${tripId}`);

  if (loading) return <Skeleton className="h-80 w-full" />;
  if (error || !data) return null;

  const p = data.pass;
  const live = p.status === 'active' || p.status === 'exited';
  const items = [
    { label: 'gp.validFrom', value: formatDateTime(p.valid_from) },
    { label: 'gp.validUntil', value: formatDateTime(p.expires_at) },
    { label: 'gp.exit', value: p.exit_time ? `${formatDateTime(p.exit_time)} · ${num(p.exit_odometer, 0)} km` : null },
    { label: 'gp.entry', value: p.entry_time ? `${formatDateTime(p.entry_time)} · ${num(p.entry_odometer, 0)} km` : null },
  ];

  const copyToken = async () => {
    try {
      await navigator.clipboard.writeText(p.token);
      toast.success(t('gp.tokenCopied'));
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="card p-5">
      <style>{`@media print {
        body * { visibility: hidden !important; }
        #gp-print, #gp-print * { visibility: visible !important; }
        #gp-print { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #fff; color: #000; }
      }`}</style>

      <h2 className="mb-4 font-semibold">{t('gp.title')}</h2>

      <div id="gp-print" className="text-center">
        <div className={`mx-auto inline-block rounded-lg bg-white p-3 ${live ? '' : 'opacity-30'}`}>
          <QRCodeSVG value={p.token} size={230} level="L" />
        </div>
        <p className="mt-3 font-mono text-xl font-bold tracking-widest">{p.code}</p>
        <p className="text-sm text-slate-500">
          {p.plate_number} · {p.driver_name}
        </p>
        <p className="text-sm text-slate-500">
          {p.request_no} · {p.destination}
        </p>
        <div className="mt-2 flex justify-center">
          <StatusBadge status={p.status} />
        </div>
      </div>

      {!live && <p className="mt-3 text-center text-xs text-slate-500">{t('gp.inactive')}</p>}

      <div className="mt-5">
        <DetailGrid items={items} />
      </div>
      <p className="mt-4 text-xs text-slate-400">{t('gp.scanHint')}</p>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="btn-secondary" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> {t('gp.print')}
        </button>
        {canRevoke && (
          <button type="button" className="btn-secondary" onClick={copyToken}>
            <Copy className="h-4 w-4" /> {t('gp.copyToken')}
          </button>
        )}
        {canRevoke && p.status === 'active' && (
          <ActionButton
            onDone={() => reload(true)}
            action={{
              key: 'revoke',
              label: 'gp.revoke',
              icon: Ban,
              variant: 'danger',
              confirm: { title: 'gp.revoke', message: 'gp.revokeMsg' },
              request: () => ({ method: 'post', url: `/gate/passes/${p.id}/revoke` }),
              success: 'gp.revoked',
            }}
          />
        )}
      </div>
    </div>
  );
}