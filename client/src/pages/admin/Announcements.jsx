import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext.jsx';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';

const MANAGE = ['system_admin', 'fleet_manager'];

export default function Announcements() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const manager = MANAGE.includes(user.role);

  const columns = [
    { key: 'title', header: 'announce.col.title', sub: (r) => (r.body.length > 90 ? `${r.body.slice(0, 90)}…` : r.body) },
    ...(manager
      ? [
          { key: 'audience', header: 'announce.col.audience', type: 'i18n', prefix: 'audience' },
          {
            key: 'is_published',
            header: 'common.status',
            render: (r) => (
              <StatusBadge status={r.is_published ? 'active' : 'inactive'} label={t(r.is_published ? 'announce.published' : 'announce.draft')} />
            ),
          },
        ]
      : []),
    { key: 'author_name', header: 'announce.col.author' },
    { key: 'created_at', header: 'common.date', type: 'date' },
  ];

  const filters = manager
    ? [
        { key: 'audience', label: 'announce.col.audience', options: ['all', 'staff', 'drivers'], prefix: 'audience' },
        {
          key: 'is_published',
          label: 'common.status',
          options: [
            { value: '1', label: 'announce.published' },
            { value: '0', label: 'announce.draft' },
          ],
        },
      ]
    : [];

  return (
    <ResourcePage
      title="menu.announcements"
      subtitle="announce.subtitle"
      endpoint="/announcements"
      columns={columns}
      filters={filters}
      canCreate={MANAGE}
      canEdit={MANAGE}
      canDelete={MANAGE}
      deleteLabel={(r) => r.title}
      form={{
        title: 'announce.add',
        editTitle: 'announce.edit',
        createLabel: 'announce.add',
        columns: 1,
        fields: [
          { name: 'title', label: 'announce.col.title', required: true, maxLength: 200 },
          { name: 'body', label: 'announce.body', type: 'textarea', rows: 6, required: true },
          { name: 'audience', label: 'announce.col.audience', type: 'select', options: ['all', 'staff', 'drivers'], prefix: 'audience', default: 'all' },
          { name: 'is_published', label: 'announce.published', type: 'checkbox', checkboxLabel: 'announce.publishNow', default: true },
        ],
      }}
    />
  );
}