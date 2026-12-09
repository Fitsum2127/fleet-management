import { ArrowDownToLine, ArrowUpFromLine, RotateCw, RefreshCw } from 'lucide-react';

export const FIT = ['system_admin', 'fleet_manager', 'mechanic'];
export const STOCK = ['system_admin', 'mechanic', 'storekeeper'];

const POSITIONS = ['front_left', 'front_right', 'rear_left', 'rear_right', 'spare'];
const CHIP = {
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  red: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300',
};

export function TireAlerts({ tire, t }) {
  const chips = [];
  if (tire.rotation_due) chips.push(['tire.alert.rotation', 'amber']);
  if (tire.replace_recommended) chips.push(['tire.alert.replace', 'red']);
  else if (tire.replace_soon) chips.push(['tire.alert.soon', 'amber']);
  if (!chips.length) return <span className="text-slate-400">—</span>;

  return (
    <div className="flex flex-wrap gap-1">
      {chips.map(([key, color]) => (
        <span key={key} className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${CHIP[color]}`}>
          {t(key)}
        </span>
      ))}
    </div>
  );
}

// Shared by the tire list and the tire details page. Each action receives (row, user) in `show`.
export const tireActions = [
  {
    key: 'mount',
    label: 'tire.mount',
    icon: ArrowDownToLine,
    variant: 'primary',
    show: (r, u) => r.status === 'in_stock' && FIT.includes(u.role),
    success: 'tire.mounted',
    form: {
      title: 'tire.mountTitle', size: 'sm', columns: 1, submitLabel: 'tire.mount',
      fields: [
        { name: 'vehicle_id', label: 'tire.vehicle', type: 'select', lookup: 'vehicles', required: true },
        { name: 'position', label: 'tire.position', type: 'select', options: POSITIONS, prefix: 'position', required: true },
        { name: 'odometer', label: 'tire.odometer', type: 'number', min: 0, step: 1, hint: 'tire.odometerHint' },
      ],
    },
    request: (r, v) => ({ method: 'post', url: `/tires/${r.id}/mount`, data: v }),
  },
  {
    key: 'unmount',
    label: 'tire.unmount',
    icon: ArrowUpFromLine,
    variant: 'secondary',
    show: (r, u) => r.status === 'mounted' && FIT.includes(u.role),
    success: 'tire.unmounted',
    form: {
      title: 'tire.unmountTitle', size: 'sm', columns: 1, submitLabel: 'tire.unmount',
      fields: [
        { name: 'condition', label: 'tire.condition', type: 'select', options: ['good', 'worn'], prefix: 'tire.cond', default: 'good' },
        { name: 'odometer', label: 'tire.odometer', type: 'number', min: 0, step: 1, hint: 'tire.odometerHint' },
      ],
    },
    request: (r, v) => ({ method: 'post', url: `/tires/${r.id}/unmount`, data: v }),
  },
  {
    key: 'rotate',
    label: 'tire.rotate',
    icon: RotateCw,
    variant: 'secondary',
    show: (r, u) => r.status === 'mounted' && FIT.includes(u.role),
    success: 'tire.rotated',
    form: {
      title: 'tire.rotateTitle', size: 'sm', columns: 1, submitLabel: 'tire.rotate',
      fields: [{ name: 'position', label: 'tire.newPosition', type: 'select', options: POSITIONS, prefix: 'position', required: true }],
    },
    request: (r, v) => ({ method: 'post', url: `/tires/${r.id}/rotate`, data: v }),
  },
  {
    key: 'status',
    label: 'tire.setStatus',
    icon: RefreshCw,
    variant: 'secondary',
    show: (r, u) => r.status !== 'mounted' && STOCK.includes(u.role),
    success: 'tire.statusChanged',
    form: {
      title: 'tire.statusTitle', size: 'sm', columns: 1, submitLabel: 'common.save',
      initial: (r) => ({ status: r.status }),
      fields: [{ name: 'status', label: 'common.status', type: 'select', options: ['in_stock', 'worn', 'disposed'], prefix: 'status', required: true }],
    },
    request: (r, v) => ({ method: 'patch', url: `/tires/${r.id}/status`, data: v }),
  },
];