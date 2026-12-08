import { useTranslation } from 'react-i18next';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { nowInput } from '../../utils/format.js';
import ResourcePage from '../../components/ui/ResourcePage.jsx';

export default function ReportIncident() {
  const { t } = useTranslation();
  const toast = useToast();
  const me = useFetch('/drivers/me');
  const assigned = me.data?.driver?.assigned_vehicle_id;

  return (
    <ResourcePage
      title="menu.reportIncident"
      subtitle="incPage.subtitle"
      endpoint="/incidents"
      lookups={['vehicles']}
      canCreate={['driver']}
      searchPlaceholder="incPage.search"
      emptyText="incPage.empty"
      afterSave={() => toast.info(t('incPage.reported'))}
      columns={[
        { key: 'incident_date', header: 'incPage.col.date', type: 'datetime', nowrap: true, sub: (r) => r.location },
        { key: 'plate_number', header: 'trip.vehicle', sub: (r) => `${r.make} ${r.model}` },
        { key: 'severity', header: 'incPage.col.severity', type: 'status' },
        { key: 'police_report_no', header: 'incPage.col.police' },
        {
          key: 'description',
          header: 'common.description',
          render: (r) => <p className="line-clamp-2 max-w-xs text-sm">{r.description}</p>,
        },
        { key: 'photos', header: 'incPage.col.photos', render: (r) => (r.photos || []).length },
      ]}
      filters={[
        { key: 'severity', label: 'incPage.col.severity', options: ['minor', 'moderate', 'severe'], prefix: 'status' },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
      form={{
        title: 'incPage.add',
        createLabel: 'incPage.add',
        size: 'lg',
        defaults: { vehicle_id: assigned ? String(assigned) : '' },
        fields: [
          { name: 'vehicle_id', label: 'incPage.f.vehicle', type: 'select', lookup: 'vehicles', required: true },
          {
            name: 'incident_date', label: 'incPage.f.date', type: 'datetime-local', required: true, default: nowInput,
            validate: (v) => (v > nowInput() ? 'errors.futureDate' : null),
          },
          { name: 'location', label: 'incPage.f.location', required: true, maxLength: 200 },
          { name: 'police_report_no', label: 'incPage.f.police', maxLength: 60 },
          {
            name: 'severity', label: 'incPage.f.severity', type: 'select', required: true, default: 'minor',
            options: ['minor', 'moderate', 'severe'], prefix: 'status',
          },
          { name: 'description', label: 'incPage.f.description', type: 'textarea', rows: 4, required: true },
          { name: 'photos', label: 'incPage.f.photos', type: 'file', multiple: true, accept: 'image/*', hint: 'incPage.f.photosHint' },
        ],
      }}
    />
  );
}