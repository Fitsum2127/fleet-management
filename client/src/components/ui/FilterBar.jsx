import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import SearchInput from './SearchInput.jsx';
import { normalizeOptions } from '../../utils/options.js';

// filter: { key, type: 'select' | 'date', label, options | lookup, prefix }
export default function FilterBar({ filters = [], params, onChange, onReset, options = {}, search = true, searchPlaceholder, extra }) {
  const { t } = useTranslation();
  if (!search && !filters.length && !extra) return null;

  const active = Object.entries(params).some(
    ([k, v]) => v !== '' && v !== null && v !== undefined && (k === 'q' || filters.some((f) => f.key === k))
  );

  return (
    <div className="card mb-4 flex flex-col gap-3 p-4 lg:flex-row lg:flex-wrap lg:items-center">
      {search && (
        <SearchInput
          className="lg:w-72"
          value={params.q || ''}
          onChange={(q) => onChange({ q })}
          placeholder={t(searchPlaceholder || 'common.search')}
        />
      )}
      {filters.map((f) => {
        const label = t(f.label, { defaultValue: f.label });
        if (f.type === 'date') {
          return (
            <label key={f.key} className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              {label}
              <input
                type="date"
                className="input lg:!w-auto"
                value={params[f.key] || ''}
                onChange={(e) => onChange({ [f.key]: e.target.value })}
              />
            </label>
          );
        }
        const opts = normalizeOptions(f, options, t);
        return (
          <select
            key={f.key}
            className="input lg:!w-auto"
            value={params[f.key] ?? ''}
            onChange={(e) => onChange({ [f.key]: e.target.value })}
          >
            <option value="">
              {label}: {t('common.all')}
            </option>
            {opts.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        );
      })}
      {extra}
      {active && (
        <button type="button" className="btn-secondary !py-2" onClick={onReset}>
          <X className="h-4 w-4" /> {t('common.clear')}
        </button>
      )}
    </div>
  );
}