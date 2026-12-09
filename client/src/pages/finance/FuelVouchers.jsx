import { useSearchParams } from 'react-router-dom';
import { Check, X, Ticket, Clock, Wallet, Droplets } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import { money, num, todayInput } from '../../utils/format.js';

const ISSUE = ['system_admin', 'fleet_manager'];
const FIN = ['system_admin', 'finance'];

export default function FuelVouchers() {
  const [query] = useSearchParams();

  return (
    <ResourcePage
      title="menu.vouchers"
      subtitle="voucher.subtitle"
      endpoint="/vouchers"
      lookups={['vehicles', 'departments']}
      defaultParams={{ status: query.get('status') || '' }}
      canCreate={ISSUE}
      canDelete={ISSUE}
      deletable={(r) => ['issued', 'rejected', 'expired'].includes(r.status)}
      deleteLabel={(r) => r.code}
      searchPlaceholder="voucher.search"
      stats={{
        endpoint: '/vouchers/stats',
        items: [
          { label: 'voucher.stat.pending', icon: Clock, color: 'amber', value: (d) => d.byStatus.issued?.count || 0 },
          { label: 'voucher.stat.pendingAmount', icon: Wallet, color: 'amber', value: (d) => money(d.byStatus.issued?.cost || 0) },
          { label: 'voucher.stat.approved', icon: Ticket, color: 'blue', value: (d) => d.byStatus.approved?.count || 0 },
          { label: 'voucher.stat.redeemed', icon: Droplets, color: 'green', value: (d) => `${num(d.byStatus.redeemed?.liters || 0, 0)} L` },
        ],
      }}
      columns={[
        { key: 'code', header: 'voucher.col.code', render: (r) => <span className="font-mono font-semibold">{r.code}</span> },
        { key: 'plate_number', header: 'voucher.col.vehicle', sub: (r) => `${r.make} ${r.model}` },
        { key: 'department_name', header: 'common.department', type: 'local' },
        { key: 'liters', header: 'voucher.col.liters', render: (r) => `${num(r.liters, 0)} L` },
        { key: 'estimated_cost', header: 'voucher.col.cost', type: 'money', nowrap: true },
        { key: 'expiry_date', header: 'voucher.col.expiry', type: 'date', nowrap: true },
        { key: 'status', header: 'common.status', type: 'status' },
        { key: 'issued_by_name', header: 'voucher.col.issuedBy', sub: (r) => r.approved_by_name },
        { key: 'created_at', header: 'common.date', type: 'date', nowrap: true },
      ]}
      filters={[
        { key: 'status', label: 'common.status', options: ['issued', 'approved', 'redeemed', 'expired', 'rejected'], prefix: 'status' },
        { key: 'vehicle_id', label: 'voucher.col.vehicle', lookup: 'vehicles' },
        { key: 'department_id', label: 'common.department', lookup: 'departments' },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
      rowActions={[
        {
          key: 'approve',
          label: 'voucher.approve',
          icon: Check,
          variant: 'success',
          show: (r, u) => FIN.includes(u.role) && r.status === 'issued',
          confirm: (r) => ({ title: 'voucher.approveTitle', message: 'voucher.approveMsg', params: { code: r.code, amount: money(r.estimated_cost) } }),
          request: (r) => ({ method: 'patch', url: `/vouchers/${r.id}/decision`, data: { decision: 'approve' } }),
          success: 'voucher.approved',
        },
        {
          key: 'reject',
          label: 'voucher.reject',
          icon: X,
          variant: 'danger',
          show: (r, u) => FIN.includes(u.role) && r.status === 'issued',
          confirm: (r) => ({ title: 'voucher.rejectTitle', message: 'voucher.rejectMsg', params: { code: r.code } }),
          request: (r) => ({ method: 'patch', url: `/vouchers/${r.id}/decision`, data: { decision: 'reject' } }),
          success: 'voucher.rejected',
        },
      ]}
      form={{
        title: 'voucher.add',
        createLabel: 'voucher.add',
        size: 'md',
        columns: 1,
        fields: [
          { name: 'vehicle_id', label: 'voucher.col.vehicle', type: 'select', lookup: 'vehicles', required: true },
          { name: 'liters', label: 'voucher.f.liters', type: 'number', min: 1, max: 1000, required: true },
          { name: 'department_id', label: 'voucher.f.department', type: 'select', lookup: 'departments', hint: 'voucher.f.departmentHint' },
          {
            name: 'expiry_date', label: 'voucher.f.expiry', type: 'date', hint: 'voucher.f.expiryHint',
            validate: (v) => (v && v < todayInput() ? 'errors.pastDate' : null),
          },
        ],
      }}
    />
  );
}