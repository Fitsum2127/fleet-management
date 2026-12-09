import { Link } from 'react-router-dom';
import { CircleDot, Gauge, RotateCw, AlertTriangle } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import { num } from '../../utils/format.js';
import { STOCK, TireAlerts, tireActions } from './tireShared.jsx';

export default function Tires() {
  return (
    <ResourcePage
      title="menu.tires"
      subtitle="tire.subtitle"
      endpoint="/tires"
      lookups={['vehicles']}
      detailPath={(r) => `/tires/${r.id}`}
      canCreate={STOCK}
      canEdit={STOCK}
      canDelete={STOCK}
      deletable={(r) => r.status !== 'mounted'}
      deleteLabel={(r) => r.serial_number}
      searchPlaceholder="tire.search"
      rowActions={tireActions}
      stats={{
        endpoint: '/tires/stats',
        items: [
          { label: 'tire.stat.total', icon: CircleDot, color: 'blue', value: (d) => d.total },
          { label: 'tire.stat.mounted', icon: Gauge, color: 'green', value: (d) => d.byStatus.mounted },
          { label: 'tire.stat.rotation', icon: RotateCw, color: 'amber', value: (d) => d.rotationDue },
          { label: 'tire.stat.replace', icon: AlertTriangle, color: 'red', value: (d) => d.replaceRecommended },
        ],
      }}
      columns={[
        { key: 'serial_number', header: 'tire.col.serial', link: (r) => `/tires/${r.id}`, sub: (r) => [r.brand, r.size].filter(Boolean).join(' · ') },
        {
          key: 'vehicle',
          header: 'tire.col.mounted',
          render: (r, ctx) =>
            r.vehicle_id ? (
              <div>
                <Link to={`/vehicles/${r.vehicle_id}`} className="font-medium text-blue-700 hover:underline dark:text-blue-400">
                  {r.plate_number}
                </Link>
                <p className="text-xs text-slate-400">{ctx.t(`position.${r.position}`)}</p>
              </div>
            ) : (
              <span className="text-slate-400">—</span>
            ),
        },
        { key: 'total_km', header: 'tire.col.km', type: 'number', digits: 0 },
        { key: 'km_since_rotation', header: 'tire.col.sinceRotation', type: 'number', digits: 0 },
        {
          key: 'tread_depth_mm',
          header: 'tire.col.tread',
          render: (r) => (r.tread_depth_mm === null || r.tread_depth_mm === undefined ? '—' : `${num(r.tread_depth_mm, 1)} mm`),
        },
        { key: 'status', header: 'common.status', type: 'status' },
        { key: 'alerts', header: 'tire.col.alerts', render: (r, ctx) => <TireAlerts tire={r} t={ctx.t} /> },
      ]}
      filters={[
        { key: 'status', label: 'common.status', options: ['in_stock', 'mounted', 'worn', 'disposed'], prefix: 'status' },
        { key: 'vehicle_id', label: 'tire.vehicle', lookup: 'vehicles' },
        { key: 'position', label: 'tire.position', options: ['front_left', 'front_right', 'rear_left', 'rear_right', 'spare'], prefix: 'position' },
        {
          key: 'alert',
          label: 'tire.col.alerts',
          options: [
            { value: 'rotation', label: 'tire.alert.rotation' },
            { value: 'replace', label: 'tire.alert.replace' },
          ],
        },
      ]}
      form={{
        title: 'tire.add',
        editTitle: 'tire.edit',
        createLabel: 'tire.add',
        size: 'lg',
        mapRow: (r) => ({ ...r, _edit: true }),
        fields: [
          { name: 'serial_number', label: 'tire.f.serial', required: true, maxLength: 60 },
          { name: 'brand', label: 'tire.f.brand', maxLength: 60 },
          { name: 'size', label: 'tire.f.size', maxLength: 30 },
          { name: 'purchase_date', label: 'tire.f.purchaseDate', type: 'date' },
          { name: 'cost', label: 'tire.f.cost', type: 'number', min: 0, default: 0 },
          { name: 'tread_depth_mm', label: 'tire.f.tread', type: 'number', min: 0, max: 30 },
          { name: 'km_traveled', label: 'tire.f.km', type: 'number', min: 0, step: 1, default: 0, hint: 'tire.f.kmHint', show: (v) => !v._edit },
          { name: '_edit', type: 'checkbox', ignore: true, show: () => false },
        ],
      }}
    />
  );
}