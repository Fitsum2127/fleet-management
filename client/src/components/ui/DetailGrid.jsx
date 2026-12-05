import { useTranslation } from 'react-i18next';

// items: [{ label, value, span }]
export default function DetailGrid({ items, columns = 2 }) {
  const { t } = useTranslation();
  const cols = columns === 3 ? 'sm:grid-cols-2 lg:grid-cols-3' : columns === 1 ? '' : 'sm:grid-cols-2';
  return (
    <dl className={`grid gap-x-6 gap-y-4 ${cols}`}>
      {items.map((it, i) => (
        <div key={i} className={it.span === 2 ? 'sm:col-span-2' : ''}>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
            {t(it.label, { defaultValue: it.label })}
          </dt>
          <dd className="mt-0.5 break-words text-sm font-medium text-slate-800 dark:text-slate-100">
            {it.value === null || it.value === undefined || it.value === '' ? '—' : it.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}