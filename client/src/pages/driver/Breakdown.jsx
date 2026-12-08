import { useTranslation } from 'react-i18next';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import ResourcePage from '../../components/ui/ResourcePage.jsx';

export default function Breakdown() {
  const { t } = useTranslation();
  const toast = useToast();
  const me = useFetch('/drivers/me');
  const assigned = me.data?.driver?.assigned_vehicle_id;

  return (
    <ResourcePage
      title="menu.breakdown"
      subtitle="breakdown.subtitle"
      endpoint="/maintenance/my-reports"
      lookups={['vehicles']}
      noSearch
      canCreate={['driver']}
      emptyText="breakdown.empty"
      afterSave={(data) => toast.info(t('breakdown.reported', { no: data.wo_no }))}
      columns={[
        { key: 'wo_no', header: 'breakdown.col.order', sub: (r) => r.title },
        { key: 'plate_number', header: 'trip.vehicle', sub: (r) => `${r.make} ${r.model}` },
        {
          key: 'description',
          header: 'common.description',
          render: (r) => <p className="line-clamp-2 max-w-xs text-sm">{r.description || '—'}</p>,
        },
        { key: 'status', header: 'common.status', type: 'status' },
        { key: 'opened_at', header: 'breakdown.col.reported', type: 'datetime', nowrap: true },
        { key: 'completed_at', header: 'breakdown.col.completed', type: 'datetime', nowrap: true },
        {
          key: 'photo',
          header: 'breakdown.col.photo',
          render: (r) =>
            r.photo ? (
              <a href={r.photo} target="_blank" rel="noreferrer">
                <img src={r.photo} alt="" className="h-10 w-10 rounded object-cover" />
              </a>
            ) : (
              <span className="text-slate-400">—</span>
            ),
        },
      ]}
      form={{
        title: 'breakdown.add',
        createLabel: 'breakdown.add',
        createUrl: '/maintenance/breakdown',
        size: 'lg',
        defaults: { vehicle_id: assigned ? String(assigned) : '' },
        fields: [
          { name: 'vehicle_id', label: 'breakdown.f.vehicle', type: 'select', lookup: 'vehicles', required: true, hint: 'breakdown.f.vehicleHint' },
          { name: 'odometer', label: 'breakdown.f.odometer', type: 'number', min: 0, step: 1 },
          { name: 'title', label: 'breakdown.f.title', required: true, maxLength: 200, span: 2 },
          { name: 'description', label: 'breakdown.f.description', type: 'textarea', rows: 4 },
          { name: 'photo', label: 'breakdown.f.photo', type: 'file', accept: 'image/*', capture: 'environment' },
        ],
      }}
    />
  );
}