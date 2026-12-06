import { QRCodeSVG } from 'qrcode.react';
import { Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';

// path example: /feedback?vehicle=3
export default function FeedbackQr({ title, subtitle, path }) {
  const { t } = useTranslation();
  const url = `${window.location.origin}${path}`;

  return (
    <div>
      <style>{`@media print {
        body * { visibility: hidden !important; }
        #qr-print, #qr-print * { visibility: visible !important; }
        #qr-print { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #fff; color: #000; border: 0; }
      }`}</style>

      <div id="qr-print" className="mx-auto max-w-sm rounded-xl border border-slate-200 p-8 text-center dark:border-slate-700">
        <p className="text-sm font-medium uppercase tracking-wide text-slate-500">{t('qr.scanToRate')}</p>
        <h3 className="mt-1 text-2xl font-bold">{title}</h3>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
        <div className="mx-auto my-5 inline-block rounded-lg bg-white p-4">
          <QRCodeSVG value={url} size={220} level="M" />
        </div>
        <p className="break-all text-xs text-slate-400">{url}</p>
        <p className="mt-2 text-sm">{t('qr.howTo')}</p>
      </div>

      <div className="mt-4 text-center">
        <button type="button" className="btn-primary" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> {t('qr.print')}
        </button>
        <p className="mt-2 text-xs text-slate-400">{t('qr.addressNote')}</p>
      </div>
    </div>
  );
}