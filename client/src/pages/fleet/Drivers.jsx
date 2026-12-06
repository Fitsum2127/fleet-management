import { useNavigate } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import ExpiryBadge from '../../components/ui/ExpiryBadge.jsx';
import { formatDate } from '../../utils/format.js';

const MANAGE = ['system_admin', 'fleet_manager'];

export default function Drivers() {
  const navigate = useNavigate();

  return (
    <ResourcePage
      title="menu.drivers"
      subtitle="drv.subtitle"
      endpoint="/drivers"
      detailPath={(r) => `/drivers/${r.id}`}
      createPath="/drivers/new"
      canCreate={MANAGE}
      canDelete={MANAGE}
      deleteLabel={(r) => r.full_name}
      searchPlaceholder="drv.search"
      columns={[
        { key: 'full_name', header: 'drv.col.name', link: (r) => `/drivers/${r.id}`, sub: (r) => r.employee_id },
        { key: 'phone', header: 'common.phone' },
        { key: 'license_number', header: 'drv.col.license', sub: (r) => r.license_grade },
        {
          key: 'license_expiry',
          header: 'drv.col.expiry',
          render: (r) => (
            <div>
              <p>{formatDate(r.license_expiry)}</p>
              <ExpiryBadge days={r.license_days_left} />
            </div>
          ),
        },
        { key: 'vehicle_plate', header: 'drv.col.vehicle' },
        { key: 'status', header: 'common.status', type: 'status' },
        {
          key: 'on_leave_today',
          header: 'drv.col.leave',
          render: (r, ctx) =>
            r.on_leave_today ? (
              <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-700 dark:bg-purple-500/20 dark:text-purple-300">
                {ctx.t('drv.onLeave')}
              </span>
            ) : (
              <span className="text-slate-400">—</span>
            ),
        },
      ]}
      filters={[
        { key: 'status', label: 'common.status', options: ['active', 'suspended', 'inactive'], prefix: 'status' },
        {
          key: 'license',
          label: 'drv.col.license',
          options: [
            { value: 'expiring', label: 'drv.licenseExpiring' },
            { value: 'expired', label: 'drv.licenseExpired' },
          ],
        },
      ]}
      rowActions={[
        {
          key: 'edit',
          label: 'common.edit',
          icon: Pencil,
          show: (r, user) => MANAGE.includes(user.role),
          onClick: (r) => navigate(`/drivers/${r.id}/edit`),
        },
      ]}
    />
  );
}