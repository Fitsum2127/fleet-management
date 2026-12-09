import ResourcePage from '../../components/ui/ResourcePage.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';

const MANAGE = ['system_admin', 'fleet_manager', 'mechanic'];
const REMOVE = ['system_admin', 'fleet_manager'];

export default function Vendors() {
  return (
    <ResourcePage
      title="menu.vendors"
      subtitle="vendor.subtitle"
      endpoint="/vendors"
      detailPath={(r) => `/vendors/${r.id}`}
      canCreate={MANAGE}
      canEdit={MANAGE}
      canDelete={REMOVE}
      deleteLabel={(r) => r.name}
      searchPlaceholder="vendor.search"
      columns={[
        { key: 'name', header: 'vendor.col.name', link: (r) => `/vendors/${r.id}`, sub: (r) => r.specialization },
        { key: 'contact_person', header: 'vendor.col.contact', sub: (r) => r.phone },
        { key: 'email', header: 'common.email' },
        { key: 'address', header: 'vendor.f.address' },
        { key: 'job_count', header: 'vendor.col.jobs', type: 'number', digits: 0 },
        { key: 'total_spent', header: 'vendor.col.spent', type: 'money', nowrap: true },
        { key: 'is_active', header: 'common.status', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} /> },
      ]}
      filters={[
        {
          key: 'is_active',
          label: 'common.status',
          options: [
            { value: '1', label: 'status.active' },
            { value: '0', label: 'status.inactive' },
          ],
        },
      ]}
      form={{
        title: 'vendor.add',
        editTitle: 'vendor.edit',
        createLabel: 'vendor.add',
        size: 'lg',
        fields: [
          { name: 'name', label: 'vendor.f.name', required: true, maxLength: 150, span: 2 },
          { name: 'contact_person', label: 'vendor.f.contact', maxLength: 120 },
          { name: 'phone', label: 'common.phone', maxLength: 30 },
          { name: 'email', label: 'common.email', type: 'email' },
          { name: 'specialization', label: 'vendor.f.specialization', maxLength: 150 },
          { name: 'address', label: 'vendor.f.address', maxLength: 255, span: 2 },
          { name: 'is_active', label: 'vendor.f.active', type: 'checkbox', checkboxLabel: 'vendor.f.active', default: true },
        ],
      }}
    />
  );
}