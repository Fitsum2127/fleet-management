import { Ban, LogOut, LogIn, XCircle, Car } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import { formatDateTime, num } from '../../utils/format.js';

const STAFF = ['system_admin', 'fleet_manager'];

function stamp(time, odometer) {
  if (!time) return <span className="text-slate-400">—</span>;
  return (
    <div className="whitespace-nowrap">
      <p>{formatDateTime(time)}</p>
      <p className="text-xs text-slate-400">{num(odometer, 0)} km</p>
    </div>
  );
}

export default function GatePasses() {
  return (
    <ResourcePage
      title="menu.entryExit"
      subtitle="gatepass.subtitle"
      endpoint="/gate/passes"
      defaultParams={{ status: 'exited' }}
      searchPlaceholder="gatepass.search"
      stats={{
        endpoint: '/gate/today',
        items: [
          { label: 'sec.stat.exits', icon: LogOut, color: 'blue', value: (d) => d.exits },
          { label: 'sec.stat.entries', icon: LogIn, color: 'green', value: (d) => d.entries },
          { label: 'sec.stat.rejected', icon: XCircle, color: 'red', value: (d) => d.rejected },
          { label: 'sec.stat.out', icon: Car, color: 'amber', value: (d) => d.vehicles_out },
        ],
      }}
      columns={[
        { key: 'code', header: 'gatepass.col.code', render: (r) => <span className="font-mono font-semibold">{r.code}</span> },
        { key: 'plate_number', header: 'gatepass.col.vehicle', sub: (r) => `${r.make} ${r.model}` },
        { key: 'driver_name', header: 'gatepass.col.driver' },
        { key: 'request_no', header: 'gatepass.col.trip', sub: (r) => r.destination },
        { key: 'passenger_count', header: 'trip.col.pax' },
        { key: 'exit_time', header: 'gatepass.col.exit', render: (r) => stamp(r.exit_time, r.exit_odometer) },
        { key: 'entry_time', header: 'gatepass.col.entry', render: (r) => stamp(r.entry_time, r.entry_odometer) },
        { key: 'status', header: 'common.status', type: 'status' },
      ]}
      filters={[{ key: 'status', label: 'common.status', options: ['active', 'exited', 'completed', 'expired', 'revoked'], prefix: 'status' }]}
      rowActions={[
        {
          key: 'revoke',
          label: 'gp.revoke',
          icon: Ban,
          variant: 'danger',
          show: (r, u) => STAFF.includes(u.role) && r.status === 'active',
          confirm: { title: 'gp.revoke', message: 'gp.revokeMsg' },
          request: (r) => ({ method: 'post', url: `/gate/passes/${r.id}/revoke` }),
          success: 'gp.revoked',
        },
      ]}
    />
  );
}