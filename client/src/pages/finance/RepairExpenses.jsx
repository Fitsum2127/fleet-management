import { useSearchParams } from 'react-router-dom';
import { Check, X, Receipt, Wrench, Wallet, ShieldCheck } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import { money } from '../../utils/format.js';

const FIN = ['system_admin', 'finance'];

export default function RepairExpenses() {
  const [query] = useSearchParams();

  return (
    <ResourcePage
      title="menu.repairExpenses"
      subtitle="repairx.subtitle"
      endpoint="/maintenance"
      lookups={['vehicles']}
      detailPath={(r) => `/maintenance/${r.id}`}
      defaultParams={{ finance_status: query.get('pending') ? 'pending' : '' }}
      searchPlaceholder="maint.search"
      stats={{
        endpoint: '/maintenance/stats',
        items: [
          { label: 'repairx.stat.pending', icon: Receipt, color: 'amber', value: (d) => d.pendingFinance },
          { label: 'repairx.stat.open', icon: Wrench, color: 'blue', value: (d) => d.openOrders },
          {
            label: 'repairx.stat.month',
            icon: Wallet,
            color: 'green',
            value: (d) => money(d.monthly.length ? d.monthly[d.monthly.length - 1].cost : 0),
          },
          { label: 'repairx.stat.warranty', icon: ShieldCheck, color: 'amber', value: (d) => d.warrantiesExpiring, to: '/warranties' },
        ],
      }}
      columns={[
        { key: 'wo_no', header: 'maint.col.order', link: (r) => `/maintenance/${r.id}`, sub: (r) => r.title },
        { key: 'plate_number', header: 'maint.col.vehicle', sub: (r) => `${r.make} ${r.model}` },
        { key: 'vendor_name', header: 'repairx.col.vendor' },
        { key: 'status', header: 'common.status', type: 'status' },
        { key: 'labor_cost', header: 'repair.col.labor', type: 'money', nowrap: true, align: 'right' },
        { key: 'parts_cost', header: 'repair.col.parts', type: 'money', nowrap: true, align: 'right' },
        { key: 'external_cost', header: 'repair.col.external', type: 'money', nowrap: true, align: 'right' },
        { key: 'total_cost', header: 'maint.col.total', type: 'money', nowrap: true, align: 'right' },
        { key: 'finance_status', header: 'maint.col.finance', type: 'status' },
      ]}
      filters={[
        { key: 'finance_status', label: 'maint.col.finance', options: ['pending', 'approved', 'rejected', 'not_required'], prefix: 'status' },
        { key: 'status', label: 'common.status', options: ['reported', 'in_garage', 'waiting_parts', 'completed', 'cancelled'], prefix: 'status' },
        { key: 'vehicle_id', label: 'maint.col.vehicle', lookup: 'vehicles' },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
      rowActions={[
        {
          key: 'approve',
          label: 'maint.finApprove',
          icon: Check,
          variant: 'success',
          show: (r, u) => FIN.includes(u.role) && r.finance_status === 'pending',
          confirm: (r) => ({ title: 'maint.finApproveTitle', message: 'maint.finApproveMsg', params: { amount: money(r.external_cost) } }),
          request: (r) => ({ method: 'patch', url: `/maintenance/${r.id}/finance`, data: { decision: 'approved' } }),
          success: 'maint.finApproved',
        },
        {
          key: 'reject',
          label: 'maint.finReject',
          icon: X,
          variant: 'danger',
          show: (r, u) => FIN.includes(u.role) && r.finance_status === 'pending',
          form: {
            title: 'maint.finRejectTitle', size: 'sm', columns: 1, submitLabel: 'maint.finReject',
            fields: [{ name: 'note', label: 'common.reason', type: 'textarea', required: true, maxLength: 500 }],
          },
          request: (r, v) => ({ method: 'patch', url: `/maintenance/${r.id}/finance`, data: { decision: 'rejected', note: v.note } }),
          success: 'maint.finRejected',
        },
      ]}
    />
  );
}