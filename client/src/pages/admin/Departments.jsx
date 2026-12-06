import ResourcePage from '../../components/ui/ResourcePage.jsx';

const ADMIN = ['system_admin'];

export default function Departments() {
  return (
    <ResourcePage
      title="menu.departments"
      subtitle="dept.subtitle"
      endpoint="/departments"
      lookups={['headCandidates']}
      canCreate={ADMIN}
      canEdit={ADMIN}
      canDelete={ADMIN}
      deleteLabel={(r) => r.name}
      columns={[
        { key: 'code', header: 'dept.col.code' },
        { key: 'name', header: 'dept.col.name', type: 'local' },
        { key: 'head_name', header: 'dept.col.head' },
        { key: 'user_count', header: 'dept.col.users', type: 'number', digits: 0 },
        { key: 'vehicle_count', header: 'dept.col.vehicles', type: 'number', digits: 0 },
      ]}
      form={{
        title: 'dept.add',
        editTitle: 'dept.edit',
        createLabel: 'dept.add',
        size: 'md',
        fields: [
          { name: 'code', label: 'dept.col.code', required: true, maxLength: 20 },
          { name: 'name', label: 'dept.nameEn', required: true },
          { name: 'name_am', label: 'dept.nameAm' },
          { name: 'head_user_id', label: 'dept.col.head', type: 'select', lookup: 'headCandidates', hint: 'dept.headHint' },
        ],
      }}
    />
  );
}