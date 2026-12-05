import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

function buildWindow(page, pages) {
  const set = new Set([1, pages, page - 1, page, page + 1]);
  const list = [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out = [];
  list.forEach((n, i) => {
    if (i && n - list[i - 1] > 1) out.push(`gap-${n}`);
    out.push(n);
  });
  return out;
}

export default function Pagination({ meta, onPage, onLimit, sizes = [10, 25, 50, 100] }) {
  const { t } = useTranslation();
  const { total, page, limit, pages } = meta;
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);
  const btn = 'rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm disabled:opacity-40 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700';

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 p-3 text-sm dark:border-slate-700 sm:flex-row">
      <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
        <span>{t('common.showing', { from, to, total })}</span>
        {onLimit && (
          <select className="input !w-auto !py-1" value={limit} onChange={(e) => onLimit(Number(e.target.value))}>
            {sizes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="flex items-center gap-1">
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(1)} title={t('common.first')}>
          <ChevronsLeft className="h-4 w-4" />
        </button>
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)} title={t('common.previous')}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        {buildWindow(page, pages).map((n) =>
          typeof n === 'string' ? (
            <span key={n} className="px-1 text-slate-400">…</span>
          ) : (
            <button
              type="button"
              key={n}
              onClick={() => onPage(n)}
              className={`min-w-9 rounded-lg px-2.5 py-1.5 text-sm ${
                n === page ? 'bg-primary text-white dark:bg-blue-500' : 'border border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700'
              }`}
            >
              {n}
            </button>
          )
        )}
        <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)} title={t('common.next')}>
          <ChevronRight className="h-4 w-4" />
        </button>
        <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(pages)} title={t('common.last')}>
          <ChevronsRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}