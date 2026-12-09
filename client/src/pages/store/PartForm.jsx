import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import DynamicForm from '../../components/ui/DynamicForm.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const FIELDS = [
  { name: 'part_no', label: 'part.f.partNo', required: true, maxLength: 50 },
  { name: 'name', label: 'part.f.name', required: true, maxLength: 150 },
  { name: 'category', label: 'part.f.category', maxLength: 80 },
  { name: 'unit', label: 'part.f.unit', default: 'pcs', maxLength: 20 },
  { name: 'min_level', label: 'part.f.minLevel', type: 'number', min: 0, step: 1, default: 5 },
  { name: 'unit_cost', label: 'part.f.unitCost', type: 'number', min: 0, default: 0 },
  { name: 'location', label: 'part.f.location', maxLength: 80 },
  { name: 'quantity', label: 'part.f.openingQty', type: 'number', min: 0, step: 1, default: 0, hint: 'part.f.openingHint', show: (v) => !v._edit },
  { name: '_edit', type: 'checkbox', ignore: true, show: () => false },
];

export default function PartForm() {
  const { id } = useParams();
  const isEdit = !!id;
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useFetch(`/parts/${id}`, { enabled: isEdit });

  if (isEdit && error) return <ErrorCard onRetry={() => reload()} />;

  return (
    <>
      <PageHeader title={t(isEdit ? 'part.edit' : 'part.add')} subtitle={isEdit && data ? `${data.part.part_no} · ${data.part.name}` : t('part.addSubtitle')} />
      <div className="card max-w-4xl p-6">
        {isEdit && loading ? (
          <Skeleton className="h-80 w-full" />
        ) : (
          <DynamicForm
            fields={FIELDS}
            initial={isEdit ? { ...data.part, _edit: true } : {}}
            onCancel={() => navigate(-1)}
            onSubmit={async (payload) => {
              if (isEdit) {
                await api.put(`/parts/${id}`, payload);
                toast.success(t('common.updated'));
                navigate(`/inventory/${id}`);
                return;
              }
              const { data: res } = await api.post('/parts', payload);
              toast.success(t('common.created'));
              navigate(`/inventory/${res.id}`);
            }}
          />
        )}
      </div>
    </>
  );
}