const COLORS = {
  available: 'bg-emerald-100 text-emerald-700',
  done: 'bg-emerald-100 text-emerald-700',
  approved: 'bg-emerald-100 text-emerald-700',
  completed: 'bg-emerald-100 text-emerald-700',
  in_use: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-blue-100 text-blue-700',
  maintenance: 'bg-amber-100 text-amber-700',
  pending_head: 'bg-amber-100 text-amber-700',
  pending_manager: 'bg-amber-100 text-amber-700',
  open: 'bg-amber-100 text-amber-700',
  out_of_service: 'bg-red-100 text-red-700',
  rejected: 'bg-red-100 text-red-700',
  'Exceeds tank capacity': 'bg-red-100 text-red-700',
  'Abnormal consumption': 'bg-red-100 text-red-700',
};

export default function Badge({ value }) {
  if (!value) return null;
  const cls = COLORS[value] || 'bg-slate-100 text-slate-700';
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${cls}`}>
      {String(value).replace(/_/g, ' ')}
    </span>
  );
}