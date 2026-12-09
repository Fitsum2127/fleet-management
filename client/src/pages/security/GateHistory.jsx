import ResourcePage from '../../components/ui/ResourcePage.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { num } from '../../utils/format.js';

export default function GateHistory() {
  return (
    <ResourcePage
      title="menu.gateHistory"
      subtitle="gatehist.subtitle"
      endpoint="/gate/logs"
      searchPlaceholder="gatehist.search"
      columns={[
        { key: 'created_at', header: 'gatehist.col.date', type: 'datetime', nowrap: true },
        { key: 'plate_number', header: 'gatehist.col.vehicle' },
        { key: 'pass_code', header: 'gatehist.col.pass', render: (r) => (r.pass_code ? <span className="font-mono text-xs">{r.pass_code}</span> : <span className="text-slate-400">—</span>) },
        { key: 'event', header: 'gatehist.col.event', type: 'i18n', prefix: 'gateEvent' },
        {
          key: 'result',
          header: 'gatehist.col.result',
          render: (r, ctx) => <StatusBadge status={r.result === 'valid' ? 'ok' : 'danger'} label={ctx.t(`status.${r.result}`)} />,
        },
        {
          key: 'reason',
          header: 'gatehist.col.reason',
          render: (r, ctx) => (r.reason ? ctx.t(`gateReason.${r.reason}`, { defaultValue: r.reason }) : <span className="text-slate-400">—</span>),
        },
        { key: 'odometer', header: 'gatehist.col.odometer', render: (r) => (r.odometer ? `${num(r.odometer, 0)} km` : '—') },
        { key: 'scanned_by_name', header: 'gatehist.col.by' },
      ]}
      filters={[
        { key: 'event', label: 'gatehist.col.event', options: ['exit', 'entry', 'rejected'], prefix: 'gateEvent' },
        { key: 'result', label: 'gatehist.col.result', options: ['valid', 'invalid'], prefix: 'status' },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
    />
  );
}