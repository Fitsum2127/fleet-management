import { useNavigate } from 'react-router-dom';
import { Wrench as WrenchIcon, CalendarClock, AlertTriangle } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { formatDate, num } from '../../utils/format.js';

const MECH = ['system_admin', 'fleet_manager', 'mechanic'];

export default function MaintenanceSchedules() {
  const navigate = useNavigate();

  return (
    <ResourcePage
      title="menu.maintenanceSchedules"
      subtitle="sched.subtitle"
      endpoint="/maintenance/schedules"
      lookups={['vehicles']}
      canCreate={MECH}
      canEdit={MECH}
      canDelete={MECH}
      deleteLabel={(r) => `${r.plate_number} - ${r.service_name}`}
      searchPlaceholder="sched.search"
      stats={{
        endpoint: '/maintenance/stats',
        items: [
          { label: 'sched.stat.overdue', icon: AlertTriangle, color: 'red', value: (d) => d.serviceOverdue },
          { label: 'sched.stat.dueSoon', icon: CalendarClock, color: 'amber', value: (d) => d.serviceDueSoon },
        ],
      }}
      columns={[
        { key: 'plate_number', header: 'sched.col.vehicle', link: (r) => `/vehicles/${r.vehicle_id}`, sub: (r) => `${r.make} ${r.model}` },
        { key: 'service_name', header: 'sched.col.service' },
        {
          key: 'interval_km',
          header: 'sched.col.interval',
          render: (r, ctx) => {
            const parts = [];
            if (r.interval_km) parts.push(`${num(r.interval_km, 0)} km`);
            if (r.interval_days) parts.push(ctx.t('sched.daysShort', { days: r.interval_days }));
            return parts.join(' / ') || '—';
          },
        },
        {
          key: 'last_service_km',
          header: 'sched.col.last',
          render: (r) => (
            <div className="whitespace-nowrap">
              <p>{num(r.last_service_km, 0)} km</p>
              <p className="text-xs text-slate-400">{formatDate(r.last_service_date)}</p>
            </div>
          ),
        },
        {
          key: 'km_remaining',
          header: 'sched.col.remaining',
          render: (r, ctx) => {
            const km = r.km_remaining;
            const days = r.days_remaining;
            if ((km === null || km === undefined) && (days === null || days === undefined)) return '—';
            return (
              <div className="whitespace-nowrap">
                {km !== null && km !== undefined && <p className={km < 0 ? 'font-semibold text-red-600' : ''}>{num(km, 0)} km</p>}
                {days !== null && days !== undefined && (
                  <p className={`text-xs ${days < 0 ? 'font-semibold text-red-600' : 'text-slate-400'}`}>{ctx.t('sched.daysShort', { days })}</p>
                )}
              </div>
            );
          },
        },
        { key: 'state', header: 'sched.col.state', type: 'status' },
        {
          key: 'is_active',
          header: 'common.status',
          render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} />,
        },
      ]}
      filters={[
        { key: 'state', label: 'sched.col.state', options: ['ok', 'due_soon', 'overdue'], prefix: 'status' },
        { key: 'vehicle_id', label: 'sched.col.vehicle', lookup: 'vehicles' },
        {
          key: 'is_active',
          label: 'common.status',
          options: [
            { value: '1', label: 'status.active' },
            { value: '0', label: 'status.inactive' },
          ],
        },
      ]}
      rowActions={[
        {
          key: 'create-wo',
          label: 'sched.createWo',
          icon: WrenchIcon,
          variant: 'primary',
          show: (r, u) => MECH.includes(u.role) && !!r.is_active,
          onClick: (r) =>
            navigate(
              `/maintenance/new?vehicle=${r.vehicle_id}&schedule=${r.id}&type=preventive&title=${encodeURIComponent(r.service_name)}`
            ),
        },
      ]}
      form={{
        title: 'sched.add',
        editTitle: 'sched.edit',
        createLabel: 'sched.add',
        size: 'lg',
        fields: [
          { name: 'vehicle_id', label: 'sched.col.vehicle', type: 'select', lookup: 'vehicles', required: true },
          { name: 'service_name', label: 'sched.f.service', required: true, maxLength: 120 },
          { name: 'interval_km', label: 'sched.f.intervalKm', type: 'number', min: 1, step: 1, hint: 'sched.intervalHint' },
          { name: 'interval_days', label: 'sched.f.intervalDays', type: 'number', min: 1, step: 1 },
          { name: 'last_service_km', label: 'sched.f.lastKm', type: 'number', min: 0, step: 1, default: 0 },
          { name: 'last_service_date', label: 'sched.f.lastDate', type: 'date' },
          { name: 'is_active', label: 'sched.f.active', type: 'checkbox', checkboxLabel: 'sched.f.active', default: true },
        ],
      }}
    />
  );
}