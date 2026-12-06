import { useNavigate } from 'react-router-dom';
import { Truck, CheckCircle2, Gauge, Wrench, Pencil } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';

const MANAGE = ['system_admin', 'fleet_manager'];
const TYPES = ['sedan', 'suv', 'pickup', 'minibus', 'bus', 'ambulance', 'truck'];

export default function Vehicles() {
  const navigate = useNavigate();

  return (
    <ResourcePage
      title="menu.vehicles"
      subtitle="veh.subtitle"
      endpoint="/vehicles"
      lookups={['departments']}
      detailPath={(r) => `/vehicles/${r.id}`}
      createPath="/vehicles/new"
      canCreate={MANAGE}
      canDelete={MANAGE}
      deleteLabel={(r) => r.plate_number}
      searchPlaceholder="veh.search"
      stats={{
        endpoint: '/vehicles/stats',
        items: [
          { label: 'veh.stat.total', icon: Truck, color: 'blue', value: (d) => d.total },
          { label: 'status.available', icon: CheckCircle2, color: 'green', value: (d) => d.byStatus.available },
          { label: 'status.in_use', icon: Gauge, color: 'blue', value: (d) => d.byStatus.in_use },
          { label: 'status.under_maintenance', icon: Wrench, color: 'amber', value: (d) => d.byStatus.under_maintenance },
        ],
      }}
      columns={[
        { key: 'plate_number', header: 'veh.col.plate', link: (r) => `/vehicles/${r.id}`, sub: (r) => `${r.make} ${r.model}${r.year ? ` · ${r.year}` : ''}` },
        { key: 'vehicle_type', header: 'veh.col.type', type: 'i18n', prefix: 'vehicleType' },
        { key: 'seats', header: 'veh.col.seats' },
        { key: 'fuel_type', header: 'veh.col.fuel', type: 'i18n', prefix: 'fuelType' },
        { key: 'current_odometer', header: 'veh.col.odometer', type: 'number', digits: 0 },
        { key: 'department_name', header: 'common.department', type: 'local' },
        { key: 'status', header: 'common.status', type: 'status' },
        { key: 'book_value', header: 'veh.col.bookValue', type: 'money' },
        {
          key: 'recommend_disposal',
          header: 'veh.col.review',
          render: (r, ctx) =>
            r.recommend_disposal ? (
              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-500/20 dark:text-red-300">
                {ctx.t('veh.disposal')}
              </span>
            ) : (
              <span className="text-slate-400">—</span>
            ),
        },
      ]}
      filters={[
        { key: 'status', label: 'common.status', options: ['available', 'in_use', 'under_maintenance', 'out_of_service'], prefix: 'status' },
        { key: 'vehicle_type', label: 'veh.col.type', options: TYPES, prefix: 'vehicleType' },
        { key: 'fuel_type', label: 'veh.col.fuel', options: ['petrol', 'diesel'], prefix: 'fuelType' },
        { key: 'department_id', label: 'common.department', lookup: 'departments' },
      ]}
      rowActions={[
        {
          key: 'edit',
          label: 'common.edit',
          icon: Pencil,
          show: (r, user) => MANAGE.includes(user.role),
          onClick: (r) => navigate(`/vehicles/${r.id}/edit`),
        },
      ]}
    />
  );
}