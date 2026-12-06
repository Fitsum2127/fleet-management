import { useSearchParams } from 'react-router-dom';
import { FileText, Download } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import ExpiryBadge from '../../components/ui/ExpiryBadge.jsx';

const MANAGE = ['system_admin', 'fleet_manager'];
const TYPES = ['libre', 'insurance', 'bolo', 'road_permit', 'other'];

export default function VehicleDocuments() {
  const [params] = useSearchParams();
  const vehicleId = params.get('vehicle_id') || '';

  return (
    <ResourcePage
      title="menu.vehicleDocuments"
      subtitle="doc.subtitle"
      endpoint="/documents"
      lookups={['vehicles']}
      defaultParams={{ vehicle_id: vehicleId }}
      canCreate={MANAGE}
      canEdit={MANAGE}
      canDelete={MANAGE}
      deleteLabel={(r) => `${r.plate_number} - ${r.doc_type}`}
      searchPlaceholder="doc.search"
      columns={[
        { key: 'plate_number', header: 'doc.col.vehicle', link: (r) => `/vehicles/${r.vehicle_id}`, sub: (r) => `${r.make} ${r.model}` },
        { key: 'doc_type', header: 'doc.col.type', type: 'i18n', prefix: 'docType' },
        { key: 'doc_number', header: 'doc.col.number' },
        { key: 'issue_date', header: 'doc.col.issued', type: 'date' },
        { key: 'expiry_date', header: 'doc.col.expires', type: 'date' },
        { key: 'days_left', header: 'common.status', render: (r) => <ExpiryBadge days={r.days_left} /> },
        {
          key: 'file_path',
          header: 'doc.col.file',
          render: (r, ctx) =>
            r.file_path ? (
              <div className="flex items-center gap-3 whitespace-nowrap">
                <a href={r.file_path} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-700 hover:underline dark:text-blue-400">
                  <FileText className="h-4 w-4" /> {ctx.t('doc.view')}
                </a>
                <a href={r.file_path} download={r.file_name || true} className="inline-flex items-center gap-1 text-slate-600 hover:underline dark:text-slate-300">
                  <Download className="h-4 w-4" /> {ctx.t('common.download')}
                </a>
              </div>
            ) : (
              <span className="text-slate-400">—</span>
            ),
        },
      ]}
      filters={[
        { key: 'status', label: 'common.status', options: ['valid', 'expiring', 'expired'], prefix: 'docStatus' },
        { key: 'doc_type', label: 'doc.col.type', options: TYPES, prefix: 'docType' },
        { key: 'vehicle_id', label: 'doc.col.vehicle', lookup: 'vehicles' },
      ]}
      form={{
        title: 'doc.add',
        editTitle: 'doc.edit',
        createLabel: 'doc.add',
        size: 'lg',
        defaults: { vehicle_id: vehicleId },
        mapRow: (r) => ({ ...r, _edit: true }),
        fields: [
          { name: 'vehicle_id', label: 'doc.col.vehicle', type: 'select', lookup: 'vehicles', required: true, disabled: (v) => v._edit },
          { name: 'doc_type', label: 'doc.col.type', type: 'select', options: TYPES, prefix: 'docType', required: true },
          { name: 'doc_number', label: 'doc.col.number' },
          { name: 'issue_date', label: 'doc.col.issued', type: 'date' },
          { name: 'expiry_date', label: 'doc.col.expires', type: 'date', hint: 'doc.expiryHint' },
          { name: 'file', label: 'doc.col.file', type: 'file', accept: '.pdf,image/*', maxMb: 10, hint: 'doc.fileHint' },
          { name: '_edit', type: 'checkbox', ignore: true, show: () => false },
        ],
      }}
    />
  );
}