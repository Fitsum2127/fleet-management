import ResourcePage from '../../components/ui/ResourcePage.jsx';
import ExpiryBadge from '../../components/ui/ExpiryBadge.jsx';

export default function Warranties() {
  return (
    <ResourcePage
      title="menu.warranties"
      subtitle="warr.subtitle"
      endpoint="/vendors/warranties"
      noSearch
      emptyText="warr.empty"
      columns={[
        { key: 'vendor_name', header: 'warr.col.vendor' },
        { key: 'wo_no', header: 'warr.col.order', link: (r) => `/maintenance/${r.work_order_id}`, sub: (r) => r.title },
        { key: 'plate_number', header: 'warr.col.vehicle' },
        { key: 'amount', header: 'warr.col.amount', type: 'money', nowrap: true },
        { key: 'warranty_start', header: 'warr.col.start', type: 'date', nowrap: true },
        { key: 'warranty_end', header: 'warr.col.end', type: 'date', nowrap: true },
        { key: 'days_left', header: 'common.status', render: (r) => <ExpiryBadge days={r.days_left} /> },
      ]}
      filters={[
        {
          key: 'status',
          label: 'common.status',
          options: [
            { value: 'active', label: 'warr.active' },
            { value: 'expiring', label: 'docStatus.expiring' },
            { value: 'expired', label: 'docStatus.expired' },
          ],
        },
      ]}
    />
  );
}