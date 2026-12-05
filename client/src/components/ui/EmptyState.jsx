import { Inbox } from 'lucide-react';

export default function EmptyState({ icon: Icon = Inbox, title, text }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
      <Icon className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
      <p className="font-medium text-slate-600 dark:text-slate-300">{title}</p>
      {text && <p className="mt-1 text-sm text-slate-400">{text}</p>}
    </div>
  );
}