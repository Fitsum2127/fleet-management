import { Check, X, Clock, Circle } from 'lucide-react';

const STYLES = {
  done: { cls: 'bg-emerald-500 text-white', icon: Check },
  rejected: { cls: 'bg-red-500 text-white', icon: X },
  pending: { cls: 'bg-amber-400 text-white', icon: Clock },
  info: { cls: 'bg-blue-500 text-white', icon: Circle },
};

// items: [{ title, subtitle, note, time, state }]
export default function Timeline({ items }) {
  return (
    <ol className="relative space-y-5 border-l-2 border-slate-200 pl-6 dark:border-slate-700">
      {items.map((it, i) => {
        const { cls, icon: Icon } = STYLES[it.state || 'info'];
        return (
          <li key={i} className="relative">
            <span className={`absolute -left-[34px] flex h-6 w-6 items-center justify-center rounded-full ${cls}`}>
              <Icon className="h-3.5 w-3.5" />
            </span>
            <p className="text-sm font-semibold">{it.title}</p>
            {it.subtitle && <p className="text-xs text-slate-500 dark:text-slate-400">{it.subtitle}</p>}
            {it.note && <p className="mt-1 rounded-lg bg-slate-100 p-2 text-sm dark:bg-slate-900/50">{it.note}</p>}
            {it.time && <p className="mt-1 text-xs text-slate-400">{it.time}</p>}
          </li>
        );
      })}
    </ol>
  );
}