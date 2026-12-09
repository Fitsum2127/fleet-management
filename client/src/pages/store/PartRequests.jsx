import { ClipboardList, PackageCheck, ShoppingCart, Check, X, PackageMinus } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import { num } from '../../utils/format.js';

const STORE = ['system_admin', 'storekeeper'];
const SEE_ORDERS = ['system_admin', 'fleet_manager', 'mechanic'];

export default function PartRequests() {
  return (
    <ResourcePage
      title="menu.partRequests"
      subtitle="preq.subtitle"
      endpoint="/parts-requests"
      lookups={['parts', 'openWorkOrders']}
      canCreate={['mechanic']}
      canDelete={(u, row) => row.status === 'pending' && (u.role === 'mechanic' || STORE.includes(u.role))}
      deleteLabel={(r) => r.part_name}
      searchPlaceholder="preq.search"
      stats={{
        endpoint: '/parts/stats',
        items: [
          { label: 'preq.stat.pending', icon: ClipboardList, color: 'amber', value: (d) => d.pendingRequests },
          { label: 'preq.stat.purchases', icon: ShoppingCart, color: 'blue', value: (d) => d.openPurchases },
        ],
      }}
      columns={[
        { key: 'part_name', header: 'preq.col.part', link: (r) => `/inventory/${r.part_id}`, sub: (r) => r.part_no },
        { key: 'quantity', header: 'preq.col.quantity', render: (r) => `${num(r.quantity, 0)} ${r.unit}` },
        {
          key: 'stock_quantity',
          header: 'preq.col.stock',
          render: (r) => {
            const short = ['pending', 'approved'].includes(r.status) && Number(r.stock_quantity) < Number(r.quantity);
            return <span className={short ? 'font-semibold text-red-600' : ''}>{num(r.stock_quantity, 0)}</span>;
          },
        },
        {
          key: 'wo_no',
          header: 'preq.col.order',
          render: (r, ctx) => {
            if (!r.wo_no) return <span className="text-slate-400">—</span>;
            return SEE_ORDERS.includes(ctx.user.role) ? (
              <a href={`/maintenance/${r.work_order_id}`} className="text-blue-700 hover:underline dark:text-blue-400">
                {r.wo_no}
              </a>
            ) : (
              r.wo_no
            );
          },
        },
        { key: 'requested_by_name', header: 'preq.col.requestedBy', sub: (r) => r.note },
        { key: 'reviewed_by_name', header: 'preq.col.reviewedBy' },
        { key: 'status', header: 'common.status', type: 'status' },
        { key: 'created_at', header: 'common.date', type: 'datetime', nowrap: true },
      ]}
      filters={[
        { key: 'status', label: 'common.status', options: ['pending', 'approved', 'issued', 'rejected'], prefix: 'status' },
        { key: 'part_id', label: 'preq.col.part', lookup: 'parts' },
      ]}
      rowActions={[
        {
          key: 'approve',
          label: 'preq.approve',
          icon: Check,
          variant: 'success',
          show: (r, u) => STORE.includes(u.role) && r.status === 'pending',
          confirm: { title: 'preq.approveTitle', message: 'preq.approveMsg' },
          request: (r) => ({ method: 'patch', url: `/parts-requests/${r.id}/decision`, data: { decision: 'approve' } }),
          success: 'preq.approved',
        },
        {
          key: 'reject',
          label: 'preq.reject',
          icon: X,
          variant: 'danger',
          show: (r, u) => STORE.includes(u.role) && r.status === 'pending',
          form: {
            title: 'preq.rejectTitle', size: 'sm', columns: 1, submitLabel: 'preq.reject',
            fields: [{ name: 'note', label: 'common.reason', type: 'textarea', required: true, maxLength: 255 }],
          },
          request: (r, v) => ({ method: 'patch', url: `/parts-requests/${r.id}/decision`, data: { decision: 'reject', note: v.note } }),
          success: 'preq.rejected',
        },
        {
          key: 'issue',
          label: 'preq.issue',
          icon: PackageMinus,
          variant: 'primary',
          show: (r, u) => STORE.includes(u.role) && r.status === 'approved',
          confirm: { title: 'preq.issueTitle', message: 'preq.issueMsg' },
          request: (r) => ({ method: 'post', url: `/parts-requests/${r.id}/issue` }),
          success: 'preq.issued',
        },
      ]}
      form={{
        title: 'preq.add',
        createLabel: 'preq.add',
        size: 'md',
        columns: 1,
        fields: [
          { name: 'part_id', label: 'preq.f.part', type: 'select', lookup: 'parts', required: true },
          { name: 'quantity', label: 'preq.f.quantity', type: 'number', min: 1, step: 1, required: true, default: 1 },
          { name: 'work_order_id', label: 'preq.f.workOrder', type: 'select', lookup: 'openWorkOrders', hint: 'preq.f.workOrderHint' },
          { name: 'note', label: 'preq.f.note', maxLength: 255 },
        ],
      }}
    />
  );
}