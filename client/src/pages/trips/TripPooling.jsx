import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader.jsx';
import PoolingSuggestions from '../../components/trips/PoolingSuggestions.jsx';

export default function TripPooling() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('menu.pooling')} subtitle={t('pool.subtitle')} />
      <div className="mb-6 flex gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
        <Info className="mt-0.5 h-5 w-5 shrink-0" />
        <p>{t('pool.help')}</p>
      </div>
      <PoolingSuggestions />
    </>
  );
}