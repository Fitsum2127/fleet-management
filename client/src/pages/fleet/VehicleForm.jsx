import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useLookups } from '../../hooks/useLookups.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import DynamicForm from '../../components/ui/DynamicForm.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const TYPES = ['sedan', 'suv', 'pickup', 'minibus', 'bus', 'ambulance', 'truck'];

const FIELDS = [
  { name: 'plate_number', label: 'veh.f.plate', required: true, maxLength: 30 },
  { name: 'make', label: 'veh.f.make', required: true },
  { name: 'model', label: 'veh.f.model', required: true },
  { name: 'year', label: 'veh.f.year', type: 'number', min: 1980, max: 2100, step: 1 },
  { name: 'vehicle_type', label: 'veh.f.type', type: 'select', options: TYPES, prefix: 'vehicleType', default: 'sedan' },
  { name: 'fuel_type', label: 'veh.f.fuelType', type: 'select', options: ['petrol', 'diesel'], prefix: 'fuelType', default: 'diesel' },
  { name: 'seats', label: 'veh.f.seats', type: 'number', min: 1, max: 100, step: 1, default: 4 },
  { name: 'tank_capacity', label: 'veh.f.tank', type: 'number', min: 1, default: 60 },
  { name: 'chassis_number', label: 'veh.f.chassis' },
  { name: 'engine_number', label: 'veh.f.engine' },
  { name: 'department_id', label: 'common.department', type: 'select', lookup: 'departments' },
  { name: 'current_odometer', label: 'veh.f.odometer', type: 'number', min: 0, step: 1, default: 0 },
  { name: 'purchase_date', label: 'veh.f.purchaseDate', type: 'date' },
  { name: 'purchase_price', label: 'veh.f.purchasePrice', type: 'number', min: 0, default: 0 },
  { name: 'salvage_value', label: 'veh.f.salvage', type: 'number', min: 0, default: 0 },
  { name: 'useful_life_years', label: 'veh.f.life', type: 'number', min: 1, max: 50, step: 1, default: 10 },
  { name: 'notes', label: 'common.notes', type: 'textarea' },
  { name: 'photo', label: 'veh.f.photo', type: 'file', accept: 'image/*' },
];

export default function VehicleForm() {
  const { id } = useParams();
  const isEdit = !!id;
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { options } = useLookups(['departments']);
  const { data, loading, error, reload } = useFetch(`/vehicles/${id}`, { enabled: isEdit });

  if (isEdit && error) return <ErrorCard onRetry={() => reload()} />;

  return (
    <>
      <PageHeader title={t(isEdit ? 'veh.edit' : 'veh.add')} subtitle={isEdit && data ? data.vehicle.plate_number : t('veh.addSubtitle')} />
      <div className="card max-w-4xl p-6">
        {isEdit && loading ? (
          <Skeleton className="h-96 w-full" />
        ) : (
          <DynamicForm
            fields={FIELDS}
            initial={isEdit ? data.vehicle : {}}
            existing={isEdit ? data.vehicle : null}
            options={options}
            onCancel={() => navigate(-1)}
            onSubmit={async (payload) => {
              const res = isEdit ? await api.put(`/vehicles/${id}`, payload) : await api.post('/vehicles', payload);
              toast.success(t(isEdit ? 'common.updated' : 'common.created'));
              navigate(`/vehicles/${isEdit ? id : res.data.id}`);
            }}
          />
        )}
      </div>
    </>
  );
}