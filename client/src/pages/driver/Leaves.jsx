import { Check, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { todayInput } from '../../utils/format.js';
import ResourcePage from '../../components/ui/ResourcePage.jsx';

const STAFF = ['system_admin', 'fleet_manager'];

export default function Leaves() {
  const { user } = useAuth();
  const staff = STAFF.includes(user.role);

  const columns = [
    ...(staff ? [{ key: 'driver_name', header: 'drv.col.name', sub: (r) => r.employee_id }] : []),
    { key: 'leave_type', header: 'common.type', type: 'i18n', prefix: 'leaveType' },
    { key: 'start_date', header: 'common.from', type: 'date', nowrap: true },
    { key: 'end_date', header: 'common.to', type: 'date', nowrap: true },
    { key: 'reason', header: 'common.reason' },
    { key: 'status', header: 'common.status', type: 'status' },
    { key: 'reviewer_name', header: 'leavePage.reviewedBy', sub: (r) => r.review_note },
  ];

  return (
    <ResourcePage
      title="menu.leaves"
      subtitle={staff ? 'leavePage.subtitleStaff' : 'leavePage.subtitle'}
      endpoint="/leaves"
      noSearch={!staff}
      searchPlaceholder="leavePage.search"
      canCreate={['driver']}
      canDelete={(u, row) => (u.role === 'driver' ? row.status === 'pending' : STAFF.includes(u.role))}
      deleteLabel={(r) => `${r.start_date} → ${r.end_date}`}
      columns={columns}
      filters={[
        { key: 'status', label: 'common.status', options: ['pending', 'approved', 'rejected'], prefix: 'status' },
        { key: 'leave_type', label: 'common.type', options: ['annual', 'sick', 'maternity', 'other'], prefix: 'leaveType' },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
      rowActions={[
        {
          key: 'approve',
          label: 'leavePage.approve',
          icon: Check,
          variant: 'success',
          show: (r, u) => STAFF.includes(u.role) && r.status === 'pending',
          confirm: { title: 'leavePage.approveTitle', message: 'leavePage.approveMsg' },
          request: (r) => ({ method: 'patch', url: `/leaves/${r.id}/decision`, data: { decision: 'approved' } }),
          success: 'leavePage.approved',
        },
        {
          key: 'reject',
          label: 'leavePage.reject',
          icon: X,
          variant: 'danger',
          show: (r, u) => STAFF.includes(u.role) && r.status === 'pending',
          form: {
            title: 'leavePage.rejectTitle',
            size: 'sm',
            columns: 1,
            submitLabel: 'leavePage.reject',
            fields: [{ name: 'note', label: 'leavePage.note', type: 'textarea', required: true, maxLength: 500 }],
          },
          request: (r, values) => ({ method: 'patch', url: `/leaves/${r.id}/decision`, data: { decision: 'rejected', note: values.note } }),
          success: 'leavePage.rejected',
        },
      ]}
      form={{
        title: 'leavePage.add',
        createLabel: 'leavePage.add',
        size: 'md',
        columns: 1,
        fields: [
          {
            name: 'leave_type', label: 'common.type', type: 'select', required: true, default: 'annual',
            options: ['annual', 'sick', 'maternity', 'other'], prefix: 'leaveType',
          },
          {
            name: 'start_date', label: 'common.from', type: 'date', required: true, default: todayInput,
            validate: (v) => (v < todayInput() ? 'errors.pastDate' : null),
          },
          {
            name: 'end_date', label: 'common.to', type: 'date', required: true, default: todayInput,
            validate: (v, vals) => (vals.start_date && v < vals.start_date ? 'leavePage.endBeforeStart' : null),
          },
          { name: 'reason', label: 'common.reason', type: 'textarea', maxLength: 500 },
        ],
      }}
    />
  );
}