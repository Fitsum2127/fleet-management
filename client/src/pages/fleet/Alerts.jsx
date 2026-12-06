import { AlertTriangle, ShieldAlert, FileText, MapPin, CheckCircle2, CheckCheck, RefreshCw } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { alertText } from '../../utils/alerts.js';

const MANAGE = ['system_admin', 'fleet_manager'];
const TYPES = [
  'document', 'license', 'service_due', 'warranty', 'tire_rotation', 'tire_replace',
  'battery', 'budget', 'low_stock', 'geofence_exit', 'route_deviation', 'after_hours',
];

export default function Alerts() {
  return (
    <ResourcePage
      title="menu.alerts"
      subtitle="alertsPage.subtitle"
      endpoint="/alerts"
      defaultParams={{ resolved: '0' }}
      canDelete={MANAGE}
      deletable={(r) => r.is_resolved}
      deleteLabel={(r) => `#${r.id}`}
      searchPlaceholder="alertsPage.search"
      stats={{
        endpoint: '/alerts/stats',
        items: [
          { label: 'alertsPage.stat.open', icon: AlertTriangle, color: 'amber', value: (d) => d.open },
          { label: 'alertsPage.stat.danger', icon: ShieldAlert, color: 'red', value: (d) => d.danger },
          { label: 'alertsPage.stat.documents', icon: FileText, color: 'blue', value: (d) => (d.byType.document || 0) + (d.byType.license || 0) },
          {
            label: 'alertsPage.stat.tracking',
            icon: MapPin,
            color: 'red',
            value: (d) => (d.byType.geofence_exit || 0) + (d.byType.route_deviation || 0) + (d.byType.after_hours || 0),
          },
        ],
      }}
      columns={[
        { key: 'alert_type', header: 'alertsPage.col.type', type: 'i18n', prefix: 'alertType' },
        { key: 'severity', header: 'alertsPage.col.severity', type: 'status' },
        {
          key: 'title',
          header: 'alertsPage.col.title',
          render: (r, ctx) => {
            const a = alertText(r, ctx.t);
            return (
              <div className="max-w-md">
                <p className="font-medium">{a.title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{a.message}</p>
              </div>
            );
          },
        },
        { key: 'plate_number', header: 'alertsPage.col.vehicle' },
        { key: 'created_at', header: 'common.date', type: 'datetime' },
        { key: 'is_resolved', header: 'common.status', render: (r) => <StatusBadge status={r.is_resolved ? 'resolved' : 'open'} /> },
      ]}
      filters={[
        { key: 'type', label: 'alertsPage.col.type', options: TYPES, prefix: 'alertType' },
        { key: 'severity', label: 'alertsPage.col.severity', options: ['info', 'warning', 'danger'], prefix: 'status' },
        {
          key: 'resolved',
          label: 'common.status',
          options: [
            { value: '0', label: 'status.open' },
            { value: '1', label: 'status.resolved' },
          ],
        },
      ]}
      rowActions={[
        {
          key: 'resolve',
          label: 'alertsPage.resolve',
          icon: CheckCircle2,
          variant: 'success',
          show: (r) => !r.is_resolved,
          request: (r) => ({ method: 'patch', url: `/alerts/${r.id}/resolve` }),
          success: 'alertsPage.resolved',
        },
      ]}
      headerActions={[
        {
          key: 'checks',
          label: 'alertsPage.runChecks',
          icon: RefreshCw,
          variant: 'secondary',
          request: () => ({ method: 'post', url: '/alerts/run-checks' }),
          success: 'alertsPage.checksDone',
        },
        {
          key: 'resolveAll',
          label: 'alertsPage.resolveAll',
          icon: CheckCheck,
          variant: 'secondary',
          confirm: { title: 'alertsPage.resolveAll', message: 'alertsPage.resolveAllMsg' },
          request: () => ({ method: 'post', url: '/alerts/resolve-all', data: {} }),
          success: 'alertsPage.allResolved',
        },
      ]}
    />
  );
}