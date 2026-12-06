import { Link } from 'react-router-dom';
import { Check, X, Ban, Siren } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { formatDate, formatTime } from '../../utils/format.js';
import { localName } from '../../utils/helpers.js';
import ResourcePage from '../../components/ui/ResourcePage.jsx';

const STAFF = ['system_admin', 'fleet_manager'];
const OPEN = ['pending_dept_head', 'pending_fleet_manager', 'assigned'];
const STATUSES = ['pending_dept_head', 'pending_fleet_manager', 'assigned', 'in_progress', 'completed', 'rejected', 'cancelled'];

export default function TripRequests() {
  const { user } = useAuth();
  const staff = STAFF.includes(user.role);
  const head = user.role === 'department_head';

  const columns = [
    {
      key: 'request_no',
      header: 'trip.col.request',
      render: (r) => (
        <div className="flex items-center gap-2">
          {r.priority === 'emergency' && <Siren className="h-4 w-4 shrink-0 text-red-600" />}
          <div>
            <Link to={`/trip-requests/${r.id}`} className="font-medium text-blue-700 hover:underline dark:text-blue-400">
              {r.request_no}
            </Link>
            <p className="text-xs text-slate-400">{formatDate(r.created_at)}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'destination',
      header: 'trip.col.destination',
      render: (r) => (
        <div className="max-w-xs">
          <p className="font-medium">{r.destination}</p>
          <p className="line-clamp-1 text-xs text-slate-400">{r.purpose}</p>
        </div>
      ),
    },
    {
      key: 'trip_date',
      header: 'trip.col.dates',
      render: (r) => (
        <div className="whitespace-nowrap">
          <p>
            {formatDate(r.trip_date)}
            {r.return_date !== r.trip_date && ` → ${formatDate(r.return_date)}`}
          </p>
          <p className="text-xs text-slate-400">{formatTime(r.departure_time)}</p>
        </div>
      ),
    },
    { key: 'passenger_count', header: 'trip.col.pax' },
    ...(staff || head
      ? [{ key: 'requester_name', header: 'trip.col.requester', sub: (r, ctx) => localName(r, 'department_name', ctx.lang) }]
      : []),
    { key: 'priority', header: 'common.priority', type: 'status' },
    { key: 'status', header: 'common.status', type: 'status' },
    {
      key: 'plate_number',
      header: 'trip.col.vehicle',
      sub: (r) => r.driver_name,
    },
  ];

  const filters = [
    { key: 'status', label: 'common.status', options: STATUSES, prefix: 'status' },
    { key: 'priority', label: 'common.priority', options: ['normal', 'high', 'emergency'], prefix: 'status' },
    { key: 'trip_type', label: 'trip.f.type', options: ['city', 'field'], prefix: 'tripType' },
    ...(staff ? [{ key: 'department_id', label: 'common.department', lookup: 'departments' }] : []),
    { key: 'from', label: 'common.from', type: 'date' },
    { key: 'to', label: 'common.to', type: 'date' },
  ];

  const rowActions = [
    {
      key: 'approve',
      label: 'trip.approve',
      icon: Check,
      variant: 'success',
      show: (r, u) => r.status === 'pending_dept_head' && u.role === 'department_head' && r.requester_id !== u.id,
      confirm: (r) => ({ title: 'trip.approveTitle', message: 'trip.approveMsg', params: { no: r.request_no } }),
      request: (r) => ({ method: 'post', url: `/trip-requests/${r.id}/dept-decision`, data: { decision: 'approve' } }),
      success: 'trip.approved',
    },
    {
      key: 'reject',
      label: 'trip.reject',
      icon: X,
      variant: 'danger',
      show: (r, u) => r.status === 'pending_dept_head' && u.role === 'department_head' && r.requester_id !== u.id,
      form: {
        title: 'trip.rejectTitle',
        size: 'sm',
        columns: 1,
        submitLabel: 'trip.reject',
        fields: [{ name: 'comment', label: 'common.reason', type: 'textarea', required: true, maxLength: 500 }],
      },
      request: (r, values) => ({
        method: 'post',
        url: `/trip-requests/${r.id}/dept-decision`,
        data: { decision: 'reject', comment: values.comment },
      }),
      success: 'trip.rejected',
    },
    {
      key: 'cancel',
      label: 'trip.cancel',
      icon: Ban,
      variant: 'danger',
      show: (r, u) => OPEN.includes(r.status) && (r.requester_id === u.id || STAFF.includes(u.role)),
      form: {
        title: 'trip.cancelTitle',
        size: 'sm',
        columns: 1,
        submitLabel: 'common.confirm',
        fields: [{ name: 'comment', label: 'trip.cancelNote', type: 'textarea', maxLength: 500 }],
      },
      request: (r, values) => ({ method: 'post', url: `/trip-requests/${r.id}/cancel`, data: { comment: values.comment } }),
      success: 'trip.cancelled',
    },
  ];

  return (
    <ResourcePage
      title={head ? 'menu.myRequests' : 'menu.tripRequests'}
      subtitle={head ? 'trip.subtitleHead' : 'trip.subtitle'}
      endpoint="/trip-requests"
      lookups={staff ? ['departments'] : []}
      detailPath={(r) => `/trip-requests/${r.id}`}
      searchPlaceholder="trip.search"
      headerActions={[
        {
          key: 'new',
          to: '/trip-requests/new',
          label: 'menu.requestVehicle',
          variant: 'primary',
          show: (u) => u.role === 'department_head',
        },
      ]}
      stats={{
        endpoint: '/trip-requests/stats',
        items: [
          { label: 'trip.stat.total', icon: Check, color: 'blue', value: (d) => d.total },
          { label: staff ? 'trip.stat.pendingStaff' : 'trip.stat.pendingHead', icon: Check, color: 'amber', value: (d) => d.pendingForMe },
          { label: 'trip.stat.active', icon: Check, color: 'blue', value: (d) => d.activeToday },
          { label: 'trip.stat.completed', icon: Check, color: 'green', value: (d) => d.byStatus.completed || 0 },
        ],
      }}
      columns={columns}
      filters={filters}
      rowActions={rowActions}
    />
  );
}