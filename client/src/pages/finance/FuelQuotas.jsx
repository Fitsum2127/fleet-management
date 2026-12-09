import ResourcePage from '../../components/ui/ResourcePage.jsx';
import ProgressBar from '../../components/ui/ProgressBar.jsx';
import { num, todayInput } from '../../utils/format.js';

const MANAGE = ['system_admin', 'fleet_manager'];

export default function FuelQuotas() {
  return (
    <ResourcePage
      title="menu.quotas"
      subtitle="quota.subtitle"
      endpoint="/fuel-quotas"
      lookups={['departments']}
      noSearch
      canCreate={MANAGE}
      canEdit={MANAGE}
      canDelete={MANAGE}
      deleteLabel={(r) => `${r.month} · ${r.department_name}`}
      columns={[
        { key: 'month', header: 'quota.col.month', nowrap: true },
        { key: 'department_name', header: 'common.department', type: 'local' },
        { key: 'quota_liters', header: 'quota.col.quota', render: (r) => `${num(r.quota_liters, 0)} L` },
        { key: 'used_liters', header: 'quota.col.used', render: (r) => `${num(r.used_liters, 0)} L` },
        {
          key: 'remaining_liters',
          header: 'quota.col.remaining',
          render: (r) => (
            <span className={r.remaining_liters < 0 ? 'font-semibold text-red-600' : ''}>{num(r.remaining_liters, 0)} L</span>
          ),
        },
        {
          key: 'usage',
          header: 'quota.col.usage',
          render: (r) => (
            <div className="w-40">
              <ProgressBar percent={r.quota_liters > 0 ? (r.used_liters / r.quota_liters) * 100 : 0} />
            </div>
          ),
        },
      ]}
      filters={[{ key: 'department_id', label: 'common.department', lookup: 'departments' }]}
      form={{
        title: 'quota.add',
        editTitle: 'quota.edit',
        createLabel: 'quota.add',
        size: 'md',
        columns: 1,
        updateUrl: () => '/fuel-quotas',
        updateMethod: 'post',
        mapRow: (r) => ({ ...r, _edit: true }),
        fields: [
          { name: 'department_id', label: 'common.department', type: 'select', lookup: 'departments', required: true, disabled: (v) => v._edit },
          { name: 'month', label: 'quota.f.month', type: 'month', required: true, default: () => todayInput().slice(0, 7), disabled: (v) => v._edit },
          { name: 'quota_liters', label: 'quota.f.liters', type: 'number', min: 0, required: true, hint: 'quota.f.hint' },
          { name: '_edit', type: 'checkbox', ignore: true, show: () => false },
        ],
      }}
    />
  );
}