import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import { money, num } from '../../utils/format.js';
import ProgressBar from './ProgressBar.jsx';

export default function BudgetPanel({ amount, spent, remaining, percent }) {
  const { t } = useTranslation();
  const p = Number(percent) || 0;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('dbudget.spent')}</p>
          <p className="text-2xl font-bold">{money(spent)}</p>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('dbudget.ofBudget', { amount: money(amount) })}</p>
      </div>

      <ProgressBar percent={p} className="my-3" />

      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <span>{t('dbudget.used', { percent: num(p, 1) })}</span>
        <span className={Number(remaining) < 0 ? 'font-semibold text-red-600' : ''}>
          {t('dbudget.remainingAmount', { amount: money(remaining) })}
        </span>
      </div>

      {p >= 80 && (
        <div
          className={`mt-4 flex gap-2 rounded-lg p-3 text-sm ${
            p >= 100
              ? 'bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-200'
              : 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200'
          }`}
        >
          <AlertTriangle className="h-5 w-5 shrink-0" />
          {p >= 100 ? t('dbudget.warn100') : t('dbudget.warn80')}
        </div>
      )}
    </div>
  );
}