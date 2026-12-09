import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useLookups } from '../../hooks/useLookups.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import DynamicForm from '../../components/ui/DynamicForm.jsx';

const FIELDS = [
  { name: 'vehicle_id', label: 'maint.f.vehicle', type: 'select', lookup: 'vehicles', required: true },
  {
    name: 'order_type', label: 'maint.f.type', type: 'select', required: true, default: 'corrective',
    options: ['preventive', 'corrective', 'breakdown'], prefix: 'orderType',
  },
  { name: 'priority', label: 'maint.f.priority', type: 'select', default: 'normal', options: ['low', 'normal', 'high', 'urgent'], prefix: 'status' },
  { name: 'odometer', label: 'maint.f.odometer', type: 'number', min: 0, step: 1 },
  { name: 'title', label: 'maint.f.title', required: true, maxLength: 200, span: 2 },
  { name: 'description', label: 'maint.f.description', type: 'textarea', rows: 4 },
  { name: 'photo', label: 'maint.f.photo', type: 'file', accept: 'image/*' },
];

export default function MaintenanceForm() {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const { options } = useLookups(['vehicles']);
  const scheduleId = query.get('schedule');

  const initial = {
    vehicle_id: query.get('vehicle') || '',
    order_type: query.get('type') || 'corrective',
    title: query.get('title') || '',
  };

  return (
    <>
      <PageHeader title={t('maint.add')} subtitle={t('maint.addSubtitle')} />
      <div className="card max-w-4xl p-6">
        <DynamicForm
          fields={FIELDS}
          initial={initial}
          options={options}
          submitLabel="maint.create"
          onCancel={() => navigate(-1)}
          onSubmit={async (payload) => {
            if (scheduleId && payload instanceof FormData) payload.append('schedule_id', scheduleId);
            const { data } = await api.post('/maintenance', payload);
            toast.success(t('maint.created', { no: data.wo_no }));
            navigate(`/maintenance/${data.id}`);
          }}
        />
      </div>
    </>
  );
}