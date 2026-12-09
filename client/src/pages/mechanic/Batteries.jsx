import { Link } from 'react-router-dom';
import { BatteryCharging, Zap, AlertTriangle, ShieldAlert, Plug, Unplug } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import ExpiryBadge from '../../components/ui/ExpiryBadge.jsx';
import { formatDate, todayInput } from '../../utils/format.js';

const FIT = ['system_admin', 'fleet_manager', 'mechanic'];
const STOCK = ['system_admin', 'mechanic', 'storekeeper'];

export default function Batteries() {
  return (
    <ResourcePage
      title="menu.batteries"
      subtitle="battery.subtitle"
      endpoint="/batteries"
      lookups={['vehicles']}
      canCreate={STOCK}
      canEdit={STOCK}
      canDelete={STOCK}
      deletable={(r) => r.status !== 'installed'}
      deleteLabel={(r) => r.serial_number}
      searchPlaceholder="battery.search"
      stats={{
        endpoint: '/batteries/stats',
        items: [
          { label: 'battery.stat.total', icon: BatteryCharging, color: 'blue', value: (d) => d.total },
          { label: 'battery.stat.installed', icon: Zap, color: 'green', value: (d) => d.byStatus.installed },
          { label: 'battery.stat.replaceDue', icon: AlertTriangle, color: 'red', value: (d) => d.replaceDue },
          { label: 'battery.stat.warranty', icon: ShieldAlert, color: 'amber', value: (d) => d.warrantyExpiring },
        ],
      }}
      columns={[
        { key: 'serial_number', header: 'battery.col.serial', sub: (r) => r.brand },
        {
          key: 'plate_number',
          header: 'battery.col.vehicle',
          render: (r) =>
            r.vehicle_id ? (
              <Link to={`/vehicles/${r.vehicle_id}`} className="font-medium text-blue-700 hover:underline dark:text-blue-400">
                {r.plate_number}
              </Link>
            ) : (
              <span className="text-slate-400">—</span>
            ),
        },
        { key: 'installed_date', header: 'battery.col.installed', type: 'date', nowrap: true },
        {
          key: 'days_to_replace',
          header: 'battery.col.replace',
          render: (r, ctx) => {
            if (r.status !== 'installed' || r.days_to_replace === null || r.days_to_replace === undefined) return '—';
            return r.days_to_replace < 0 ? (
              <span className="font-semibold text-red-600">{ctx.t('battery.overdueDays', { days: -r.days_to_replace })}</span>
            ) : (
              ctx.t('battery.daysLeft', { days: r.days_to_replace })
            );
          },
        },
        {
          key: 'warranty_end',
          header: 'battery.col.warranty',
          render: (r) =>
            r.warranty_end ? (
              <div>
                <p className="whitespace-nowrap">{formatDate(r.warranty_end)}</p>
                <ExpiryBadge days={r.warranty_days_left} />
              </div>
            ) : (
              <span className="text-slate-400">—</span>
            ),
        },
        { key: 'state', header: 'battery.col.state', type: 'status' },
        { key: 'status', header: 'common.status', type: 'status' },
      ]}
      filters={[
        { key: 'status', label: 'common.status', options: ['in_stock', 'installed', 'replaced', 'disposed'], prefix: 'status' },
        { key: 'vehicle_id', label: 'battery.col.vehicle', lookup: 'vehicles' },
        {
          key: 'state',
          label: 'battery.col.state',
          options: [
            { value: 'replace_due', label: 'status.replace_due' },
            { value: 'due_soon', label: 'status.due_soon' },
            { value: 'warranty_expiring', label: 'battery.warrantyExpiring' },
          ],
        },
      ]}
      rowActions={[
        {
          key: 'install',
          label: 'battery.install',
          icon: Plug,
          variant: 'primary',
          show: (r, u) => r.status === 'in_stock' && FIT.includes(u.role),
          success: 'battery.installedMsg',
          form: {
            title: 'battery.installTitle', size: 'sm', columns: 1, submitLabel: 'battery.install',
            fields: [
              { name: 'vehicle_id', label: 'battery.col.vehicle', type: 'select', lookup: 'vehicles', required: true },
              { name: 'installed_date', label: 'battery.installDate', type: 'date', default: todayInput },
            ],
          },
          request: (r, v) => ({ method: 'post', url: `/batteries/${r.id}/install`, data: v }),
        },
        {
          key: 'remove',
          label: 'battery.remove',
          icon: Unplug,
          variant: 'secondary',
          show: (r, u) => r.status === 'installed' && FIT.includes(u.role),
          success: 'battery.removedMsg',
          form: {
            title: 'battery.removeTitle', size: 'sm', columns: 1, submitLabel: 'battery.remove',
            fields: [
              {
                name: 'status', label: 'battery.removeStatus', type: 'select', required: true, default: 'replaced',
                options: ['replaced', 'disposed', 'in_stock'], prefix: 'status',
              },
            ],
          },
          request: (r, v) => ({ method: 'post', url: `/batteries/${r.id}/remove`, data: v }),
        },
      ]}
      form={{
        title: 'battery.add',
        editTitle: 'battery.edit',
        createLabel: 'battery.add',
        size: 'lg',
        fields: [
          { name: 'serial_number', label: 'battery.f.serial', required: true, maxLength: 60 },
          { name: 'brand', label: 'battery.f.brand', maxLength: 60 },
          { name: 'purchase_date', label: 'battery.f.purchaseDate', type: 'date' },
          { name: 'warranty_end', label: 'battery.f.warrantyEnd', type: 'date' },
          { name: 'replace_after_months', label: 'battery.f.months', type: 'number', min: 1, max: 120, step: 1, default: 36 },
          { name: 'cost', label: 'battery.f.cost', type: 'number', min: 0, default: 0 },
        ],
      }}
    />
  );
}