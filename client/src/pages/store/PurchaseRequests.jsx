import { ClipboardList, Check, X, PackageCheck, Wallet, PackagePlus } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import { money, num } from '../../utils/format.js';

const FINANCE = ['system_admin', 'finance'];
const STORE = ['system_admin', 'storekeeper'];
const CREATE = ['system_admin', 'storekeeper', 'mechanic'];

export default function PurchaseRequests() {
  return (
    <ResourcePage
      title="menu.purchaseRequests"
      subtitle="purch.subtitle"
      endpoint="/purchase-requests"
      lookups={['parts']}
      canCreate={CREATE}
      canDelete={(u, row) => row.status === 'pending' && (u.id === row.requested_by || u.role === 'system_admin')}
      deleteLabel={(r) => r.item_name}
      searchPlaceholder="purch.search"
      stats={{
        endpoint: '/purchase-requests/stats',
        items: [
          { label: 'purch.stat.pending', icon: ClipboardList, color: 'amber', value: (d) => d.byStatus.pending?.count || 0 },
          { label: 'purch.stat.approved', icon: Check, color: 'blue', value: (d) => d.byStatus.approved?.count || 0 },
          { label: 'purch.stat.purchased', icon: PackageCheck, color: 'green', value: (d) => d.byStatus.purchased?.count || 0 },
          { label: 'purch.stat.pendingAmount', icon: Wallet, color: 'amber', value: (d) => money(d.byStatus.pending?.amount || 0) },
        ],
      }}
      columns={[
        { key: 'item_name', header: 'purch.col.item', link: (r) => (r.part_id ? `/inventory/${r.part_id}` : null), sub: (r) => r.part_no || r.note },
        { key: 'quantity', header: 'purch.col.quantity', render: (r) => `${num(r.quantity, 0)}${r.unit ? ` ${r.unit}` : ''}` },
        { key: 'estimated_cost', header: 'purch.col.cost', type: 'money', nowrap: true },
        { key: 'requested_by_name', header: 'purch.col.requestedBy' },
        { key: 'reviewed_by_name', header: 'purch.col.reviewedBy' },
        { key: 'status', header: 'common.status', type: 'status' },
        { key: 'created_at', header: 'common.date', type: 'datetime', nowrap: true },
      ]}
      filters={[
        { key: 'status', label: 'common.status', options: ['pending', 'approved', 'purchased', 'rejected'], prefix: 'status' },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
      rowActions={[
        {
          key: 'approve',
          label: 'purch.approve',
          icon: Check,
          variant: 'success',
          show: (r, u) => FINANCE.includes(u.role) && r.status === 'pending',
          confirm: { title: 'purch.approveTitle', message: 'purch.approveMsg' },
          request: (r) => ({ method: 'patch', url: `/purchase-requests/${r.id}/decision`, data: { decision: 'approve' } }),
          success: 'purch.approved',
        },
        {
          key: 'reject',
          label: 'purch.reject',
          icon: X,
          variant: 'danger',
          show: (r, u) => FINANCE.includes(u.role) && r.status === 'pending',
          form: {
            title: 'purch.rejectTitle', size: 'sm', columns: 1, submitLabel: 'purch.reject',
            fields: [{ name: 'note', label: 'common.reason', type: 'textarea', required: true, maxLength: 255 }],
          },
          request: (r, v) => ({ method: 'patch', url: `/purchase-requests/${r.id}/decision`, data: { decision: 'reject', note: v.note } }),
          success: 'purch.rejected',
        },
        {
          key: 'receive',
          label: 'purch.receive',
          icon: PackagePlus,
          variant: 'primary',
          show: (r, u) => STORE.includes(u.role) && r.status === 'approved',
          form: {
            title: 'purch.receiveTitle', size: 'sm', columns: 1, submitLabel: 'purch.receive',
            initial: (r) => ({ actual_cost: r.estimated_cost }),
            fields: [{ name: 'actual_cost', label: 'purch.f.actual', type: 'number', min: 0, hint: 'purch.f.actualHint' }],
          },
          request: (r, v) => ({ method: 'post', url: `/purchase-requests/${r.id}/receive`, data: v }),
          success: 'purch.received',
        },
      ]}
      form={{
        title: 'purch.add',
        createLabel: 'purch.add',
        size: 'md',
        columns: 1,
        fields: [
          { name: 'item_name', label: 'purch.f.item', required: true, maxLength: 150 },
          { name: 'part_id', label: 'purch.f.part', type: 'select', lookup: 'parts', hint: 'purch.f.partHint' },
          { name: 'quantity', label: 'purch.f.quantity', type: 'number', min: 1, step: 1, required: true, default: 1 },
          { name: 'estimated_cost', label: 'purch.f.cost', type: 'number', min: 0, hint: 'purch.f.costHint' },
          { name: 'note', label: 'purch.f.note', maxLength: 255 },
        ],
      }}
    />
  );
}