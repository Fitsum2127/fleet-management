import { Check, ShieldAlert, Fuel } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import { money } from '../../utils/format.js';

const REASONS = ['liters_exceed_tank', 'low_distance', 'low_efficiency', 'rapid_refill'];

export default function FuelFlags() {
  return (
    <ResourcePage
      title="menu.fuelFlags"
      subtitle="flag.subtitle"
      endpoint="/fuel/flags"
      lookups={['vehicles']}
      defaultParams={{ status: 'open' }}
      noSearch
      emptyText="flag.empty"
      stats={{
        endpoint: '/fuel/stats',
        items: [
          { label: 'flag.stat.open', icon: ShieldAlert, color: 'red', value: (d) => d.openFlags },
          { label: 'flag.stat.month', icon: Fuel, color: 'blue', value: (d) => money(d.thisMonth.cost) },
        ],
      }}
      columns={[
        { key: 'fuel_date', header: 'flag.col.date', type: 'datetime', nowrap: true },
        { key: 'plate_number', header: 'flag.col.vehicle', sub: (r) => r.driver_name },
        {
          key: 'reason_code',
          header: 'flag.col.reason',
          render: (r, ctx) => (
            <div className="max-w-sm">
              <p className="font-medium">{ctx.t(`flagReason.${r.reason_code}`, { defaultValue: r.reason_code })}</p>
              <p className="text-xs text-slate-400">{r.reason}</p>
            </div>
          ),
        },
        { key: 'liters', header: 'flag.col.liters', type: 'number' },
        { key: 'km_since_last', header: 'flag.col.distance', type: 'number', digits: 0 },
        { key: 'km_per_liter', header: 'flag.col.efficiency', type: 'number' },
        { key: 'status', header: 'common.status', type: 'status' },
        { key: 'reviewer_name', header: 'flag.col.reviewedBy' },
      ]}
      filters={[
        { key: 'status', label: 'common.status', options: ['open', 'reviewed'], prefix: 'status' },
        { key: 'reason_code', label: 'flag.col.reason', options: REASONS, prefix: 'flagReason' },
        { key: 'vehicle_id', label: 'flag.col.vehicle', lookup: 'vehicles' },
      ]}
      rowActions={[
        {
          key: 'review',
          label: 'flag.review',
          icon: Check,
          variant: 'success',
          show: (r) => r.status === 'open',
          confirm: { title: 'flag.review', message: 'flag.reviewMsg' },
          request: (r) => ({ method: 'patch', url: `/fuel/flags/${r.id}/review` }),
          success: 'flag.reviewed',
        },
      ]}
    />
  );
}