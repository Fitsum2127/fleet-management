import { useTranslation } from 'react-i18next';

const GREEN = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300';
const AMBER = 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300';
const RED = 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300';

export default function ExpiryBadge({ days }) {
  const { t } = useTranslation();
  if (days === null || days === undefined || days === '') return <span className="text-slate-400">—</span>;
  const d = Number(days);

  let cls = GREEN;
  let label = t('docStatus.valid');
  if (d < 0) {
    cls = RED;
    label = t('docStatus.expired');
  } else if (d <= 7) {
    cls = RED;
    label = t('docStatus.critical');
  } else if (d <= 30) {
    cls = AMBER;
    label = t('docStatus.expiring');
  }

  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {label}
      {d >= 0 && ` · ${t('docStatus.daysLeft', { days: d })}`}
    </span>
  );
}