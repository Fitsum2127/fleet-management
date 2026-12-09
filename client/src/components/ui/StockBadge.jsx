import { useTranslation } from 'react-i18next';
import StatusBadge from './StatusBadge.jsx';

export default function StockBadge({ quantity, min }) {
  const { t } = useTranslation();
  const q = Number(quantity);
  if (q <= 0) return <StatusBadge status="danger" label={t('stock.out')} />;
  if (q <= Number(min)) return <StatusBadge status="warning" label={t('stock.low')} />;
  return <StatusBadge status="ok" label={t('stock.ok')} />;
}