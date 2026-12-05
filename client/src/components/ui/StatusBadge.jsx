import { useTranslation } from 'react-i18next';
import { humanize } from '../../utils/format.js';

const COLORS = {
  green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  blue: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  red: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300',
  slate: 'bg-slate-200 text-slate-600 dark:bg-slate-600/40 dark:text-slate-300',
  purple: 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
};

const MAP = {
  available: 'green', in_use: 'blue', under_maintenance: 'amber', out_of_service: 'red',
  active: 'green', inactive: 'slate', suspended: 'amber',
  pending: 'amber', pending_dept_head: 'amber', pending_fleet_manager: 'amber',
  approved: 'green', rejected: 'red', assigned: 'blue', in_progress: 'blue', completed: 'green',
  cancelled: 'slate', scheduled: 'purple',
  reported: 'amber', in_garage: 'blue', waiting_parts: 'purple',
  exited: 'blue', expired: 'red', revoked: 'red',
  issued: 'blue', redeemed: 'green',
  submitted: 'blue', under_review: 'amber', settled: 'green',
  unpaid: 'amber', paid: 'green', disputed: 'purple',
  new: 'blue', reviewed: 'amber', closed: 'slate',
  in_stock: 'blue', mounted: 'green', worn: 'amber', disposed: 'slate',
  installed: 'green', replaced: 'slate', purchased: 'green',
  ok: 'green', due_soon: 'amber', overdue: 'red', replace_due: 'red',
  minor: 'blue', moderate: 'amber', severe: 'red',
  low: 'slate', normal: 'slate', high: 'amber', emergency: 'red', urgent: 'red',
  info: 'blue', warning: 'amber', danger: 'red',
  valid: 'green', invalid: 'red', open: 'amber', resolved: 'green', read: 'slate',
};

export default function StatusBadge({ status, label, prefix = 'status' }) {
  const { t } = useTranslation();
  const color = COLORS[MAP[status] || 'slate'];
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${color}`}>
      {label || t(`${prefix}.${status}`, { defaultValue: humanize(status) })}
    </span>
  );
}