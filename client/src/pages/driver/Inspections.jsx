import { ClipboardCheck, ClipboardList } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';

const STAFF = ['system_admin', 'fleet_manager'];

export default function Inspections() {
  return (
    <ResourcePage
      title="menu.inspections"
      subtitle="insp.listSubtitle"
      endpoint="/inspections"
      lookups={['vehicles']}
      detailPath={(r) => `/inspections/${r.id}`}
      canDelete={STAFF}
      deleteLabel={(r) => `#${r.id}`}
      searchPlaceholder="insp.search"
      headerActions={[
        { key: 'pre', to: '/pre-trip', label: 'menu.preTrip', variant: 'primary', icon: ClipboardCheck, show: (u) => u.role === 'driver' },
        { key: 'post', to: '/post-trip', label: 'menu.postTrip', variant: 'secondary', icon: ClipboardList, show: (u) => u.role === 'driver' },
      ]}
      columns={[
        { key: 'created_at', header: 'common.date', type: 'datetime', link: (r) => `/inspections/${r.id}`, nowrap: true },
        { key: 'plate_number', header: 'trip.vehicle', sub: (r) => `${r.make} ${r.model}` },
        { key: 'inspection_type', header: 'common.type', type: 'i18n', prefix: 'inspectionType' },
        { key: 'driver_name', header: 'trip.driver' },
        { key: 'odometer', header: 'veh.col.odometer', type: 'number', digits: 0 },
        { key: 'problem_count', header: 'insp.problems', type: 'number', digits: 0 },
        {
          key: 'has_critical_failure',
          header: 'insp.colCritical',
          render: (r, ctx) =>
            r.has_critical_failure ? (
              <StatusBadge status="danger" label={ctx.t('common.yes')} />
            ) : (
              <span className="text-slate-400">{ctx.t('common.no')}</span>
            ),
        },
      ]}
      filters={[
        { key: 'inspection_type', label: 'common.type', options: ['pre_trip', 'post_trip'], prefix: 'inspectionType' },
        { key: 'critical', label: 'insp.colCritical', options: [{ value: '1', label: 'insp.criticalOnly' }] },
        { key: 'vehicle_id', label: 'trip.vehicle', lookup: 'vehicles' },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
    />
  );
}