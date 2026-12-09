import { Wrench, Clock, Receipt, CalendarClock, Plus } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';

const MECH = ['system_admin', 'fleet_manager', 'mechanic'];
const MANAGER = ['system_admin', 'fleet_manager'];

export default function Maintenance() {
  return (
    <ResourcePage
      title="menu.maintenance"
      subtitle="maint.subtitle"
      endpoint="/maintenance"
      lookups={['vehicles']}
      detailPath={(r) => `/maintenance/${r.id}`}
      canDelete={MANAGER}
      deletable={(r) => ['reported', 'cancelled'].includes(r.status)}
      deleteLabel={(r) => r.wo_no}
      searchPlaceholder="maint.search"
      headerActions={[
        { key: 'add', to: '/maintenance/new', label: 'maint.add', variant: 'primary', icon: Plus, show: (u) => MECH.includes(u.role) },
      ]}
      stats={{
        endpoint: '/maintenance/stats',
        items: [
          { label: 'maint.stat.open', icon: Wrench, color: 'amber', value: (d) => d.openOrders },
          { label: 'maint.stat.waitingParts', icon: Clock, color: 'blue', value: (d) => d.byStatus.waiting_parts },
          { label: 'maint.stat.pendingFinance', icon: Receipt, color: 'amber', value: (d) => d.pendingFinance },
          { label: 'maint.stat.serviceOverdue', icon: CalendarClock, color: 'red', value: (d) => d.serviceOverdue },
        ],
      }}
      columns={[
        { key: 'wo_no', header: 'maint.col.order', link: (r) => `/maintenance/${r.id}`, sub: (r) => r.title },
        { key: 'plate_number', header: 'maint.col.vehicle', sub: (r) => `${r.make} ${r.model}` },
        { key: 'order_type', header: 'maint.col.type', type: 'i18n', prefix: 'orderType' },
        { key: 'priority', header: 'maint.col.priority', type: 'status' },
        { key: 'status', header: 'common.status', type: 'status' },
        { key: 'mechanic_name', header: 'maint.col.mechanic' },
        { key: 'opened_at', header: 'maint.col.opened', type: 'date', nowrap: true },
        { key: 'total_cost', header: 'maint.col.total', type: 'money', nowrap: true },
        { key: 'finance_status', header: 'maint.col.finance', type: 'status' },
      ]}
      filters={[
        { key: 'status', label: 'common.status', options: ['reported', 'in_garage', 'waiting_parts', 'completed', 'cancelled'], prefix: 'status' },
        { key: 'order_type', label: 'maint.col.type', options: ['preventive', 'corrective', 'breakdown'], prefix: 'orderType' },
        { key: 'priority', label: 'maint.col.priority', options: ['low', 'normal', 'high', 'urgent'], prefix: 'status' },
        { key: 'finance_status', label: 'maint.col.finance', options: ['pending', 'approved', 'rejected'], prefix: 'status' },
        { key: 'vehicle_id', label: 'maint.col.vehicle', lookup: 'vehicles' },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
    />
  );
}