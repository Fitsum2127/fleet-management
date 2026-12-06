import { CheckCheck, Reply } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';

const MANAGE = ['system_admin', 'fleet_manager'];

export default function ContactMessages() {
  return (
    <ResourcePage
      title="menu.contactMessages"
      subtitle="contactPage.subtitle"
      endpoint="/contact"
      canDelete={MANAGE}
      deleteLabel={(r) => r.subject}
      columns={[
        { key: 'name', header: 'contactPage.col.from', sub: (r) => r.email },
        { key: 'subject', header: 'contactPage.col.subject' },
        {
          key: 'message',
          header: 'contactPage.col.message',
          render: (r) => <p className="max-w-md whitespace-pre-line text-sm">{r.message}</p>,
        },
        { key: 'status', header: 'common.status', type: 'status' },
        { key: 'created_at', header: 'common.date', type: 'datetime' },
      ]}
      filters={[{ key: 'status', label: 'common.status', options: ['new', 'read'], prefix: 'status' }]}
      rowActions={[
        {
          key: 'read',
          label: 'contactPage.markRead',
          icon: CheckCheck,
          variant: 'success',
          show: (r) => r.status === 'new',
          request: (r) => ({ method: 'patch', url: `/contact/${r.id}/status`, data: { status: 'read' } }),
          success: 'contactPage.marked',
        },
        {
          key: 'reply',
          label: 'contactPage.reply',
          icon: Reply,
          variant: 'primary',
          onClick: (r) => {
            window.location.href = `mailto:${r.email}?subject=${encodeURIComponent(`Re: ${r.subject}`)}`;
          },
        },
      ]}
    />
  );
}