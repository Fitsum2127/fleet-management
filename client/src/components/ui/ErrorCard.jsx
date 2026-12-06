import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function ErrorCard({ onRetry }) {
  const { t } = useTranslation();
  return (
    <div className="card mx-auto max-w-md p-8 text-center">
      <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-amber-500" />
      <p className="font-medium">{t('common.loadFailed')}</p>
      {onRetry && (
        <button type="button" className="btn-primary mt-4" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" /> {t('common.retry')}
        </button>
      )}
    </div>
  );
}