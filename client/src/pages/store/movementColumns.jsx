import { formatDateTime, money, num } from '../../utils/format.js';

// Shared by the Stock History page and the Stock In / Stock Out pages.
export const movementColumns = [
  { key: 'created_at', header: 'stock.col.date', render: (r) => formatDateTime(r.created_at), nowrap: true },
  { key: 'part_name', header: 'stock.col.part', link: (r) => `/inventory/${r.part_id}`, sub: (r) => r.part_no },
  {
    key: 'movement_type',
    header: 'stock.col.type',
    render: (r, ctx) => (
      <span
        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
          r.movement_type === 'in'
            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
            : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
        }`}
      >
        {ctx.t(`movement.${r.movement_type}`)}
      </span>
    ),
  },
  {
    key: 'quantity',
    header: 'stock.col.quantity',
    render: (r) => (
      <span className={`font-semibold ${r.movement_type === 'in' ? 'text-emerald-600' : 'text-amber-600'}`}>
        {r.movement_type === 'in' ? '+' : '−'}
        {num(r.quantity, 0)} {r.unit}
      </span>
    ),
  },
  { key: 'unit_cost', header: 'stock.col.unitCost', render: (r) => money(r.unit_cost), nowrap: true },
  {
    key: 'reference_type',
    header: 'stock.col.reference',
    render: (r, ctx) => (
      <div>
        <p>
          {r.reference_type ? ctx.t(`stock.ref.${r.reference_type}`, { defaultValue: r.reference_type }) : '—'}
          {r.reference_id ? ` #${r.reference_id}` : ''}
        </p>
        {r.note && <p className="text-xs text-slate-400">{r.note}</p>}
      </div>
    ),
  },
  { key: 'user_name', header: 'stock.col.user' },
];