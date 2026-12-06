import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { todayInput } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import DynamicForm from '../../components/ui/DynamicForm.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const FIELDS = [
  { name: 'destination', label: 'trip.f.destination', required: true, maxLength: 150 },
  { name: 'origin', label: 'trip.f.origin', default: 'Hawassa', maxLength: 150 },
  { name: 'trip_type', label: 'trip.f.type', type: 'select', options: ['city', 'field'], prefix: 'tripType', required: true, default: 'city' },
  {
    name: 'priority', label: 'common.priority', type: 'select', options: ['normal', 'high', 'emergency'], prefix: 'status',
    default: 'normal', hint: 'trip.f.priorityHint', show: (v) => !v._edit,
  },
  { name: 'trip_date', label: 'trip.f.tripDate', type: 'date', required: true, default: todayInput },
  { name: 'return_date', label: 'trip.f.returnDate', type: 'date', required: true, default: todayInput },
  { name: 'departure_time', label: 'trip.f.departure', type: 'time', required: true, default: '07:30' },
  { name: 'return_time', label: 'trip.f.returnTime', type: 'time' },
  { name: 'passenger_count', label: 'trip.f.pax', type: 'number', min: 1, max: 100, step: 1, required: true, default: 1 },
  { name: 'estimated_km', label: 'trip.f.km', type: 'number', min: 1, step: 1, hint: 'trip.f.kmHint' },
  { name: 'purpose', label: 'trip.f.purpose', type: 'textarea', required: true, maxLength: 500 },
  { name: 'passenger_names', label: 'trip.f.names', type: 'textarea', rows: 2, hint: 'trip.f.namesHint' },
  { name: '_edit', type: 'checkbox', ignore: true, show: () => false },
];

export default function TripRequestForm() {
  const { id } = useParams();
  const isEdit = !!id;
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useFetch(`/trip-requests/${id}`, { enabled: isEdit });

  if (isEdit && error) return <ErrorCard onRetry={() => reload()} />;

  const validate = (v) => {
    const e = {};
    if (v.trip_date && v.trip_date < todayInput()) e.trip_date = t('errors.pastDate');
    if (v.return_date && v.trip_date && v.return_date < v.trip_date) e.return_date = t('errors.returnBeforeDeparture');
    if (v.trip_date && v.trip_date === v.return_date && v.return_time && v.departure_time && v.return_time <= v.departure_time) {
      e.return_time = t('errors.returnBeforeDeparture');
    }
    return e;
  };

  return (
    <>
      <PageHeader
        title={t(isEdit ? 'trip.edit' : 'menu.requestVehicle')}
        subtitle={isEdit && data ? data.request.request_no : t('trip.newSubtitle')}
      />
      <div className="card max-w-4xl p-6">
        {isEdit && loading ? (
          <Skeleton className="h-96 w-full" />
        ) : (
          <DynamicForm
            fields={FIELDS}
            initial={isEdit ? { ...data.request, _edit: true } : {}}
            validate={validate}
            submitLabel={isEdit ? 'common.save' : 'trip.submit'}
            onCancel={() => navigate(-1)}
            onSubmit={async (payload) => {
              if (isEdit) {
                await api.put(`/trip-requests/${id}`, payload);
                toast.success(t('common.updated'));
                navigate(`/trip-requests/${id}`);
                return;
              }
              const { data: res } = await api.post('/trip-requests', payload);
              toast.success(t('trip.submitted', { no: res.request_no }));
              navigate(`/trip-requests/${res.id}`);
            }}
          />
        )}
      </div>
    </>
  );
}