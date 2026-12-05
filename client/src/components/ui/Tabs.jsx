import { useTranslation } from 'react-i18next';

// tabs: [{ key, label, count? }]
export default function Tabs({ tabs, value, onChange }) {
  const { t } = useTranslation();
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-700">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          onClick={() => onChange(tab.key)}
          className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            value === tab.key
              ? 'border-primary text-primary dark:border-blue-400 dark:text-blue-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          {t(tab.label, { defaultValue: tab.label })}
          {tab.count !== undefined && tab.count !== null && (
            <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs dark:bg-slate-700">{tab.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}