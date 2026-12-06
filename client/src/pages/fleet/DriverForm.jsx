import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Copy } from 'lucide-react';
import api from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useLookups } from '../../hooks/useLookups.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import DynamicForm from '../../components/ui/DynamicForm.jsx';
import Modal from '../../components/ui/Modal.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const FIELDS = [
  { name: 'full_name', label: 'drv.f.name', required: true },
  { name: 'email', label: 'common.email', type: 'email', required: true },
  { name: 'phone', label: 'common.phone' },
  { name: 'employee_id', label: 'drv.f.employeeId' },
  { name: 'license_number', label: 'drv.f.license', required: true },
  { name: 'license_grade', label: 'drv.f.grade' },
  { name: 'license_expiry', label: 'drv.f.licenseExpiry', type: 'date', required: true },
  { name: 'hire_date', label: 'drv.f.hireDate', type: 'date' },
  { name: 'assigned_vehicle_id', label: 'drv.f.vehicle', type: 'select', lookup: 'vehicles' },
  { name: 'department_id', label: 'common.department', type: 'select', lookup: 'departments' },
  { name: 'address', label: 'drv.f.address', span: 2 },
  {
    name: 'status', label: 'common.status', type: 'select', prefix: 'status',
    options: ['active', 'suspended', 'inactive'], show: (v) => v._edit,
  },
  {
    name: 'password', label: 'drv.f.password', type: 'password', minLength: 8, minMessage: 'validation.passwordMin',
    hint: 'drv.f.passwordHint', show: (v) => !v._edit,
  },
  { name: 'photo', label: 'drv.f.photo', type: 'file', accept: 'image/*' },
  { name: '_edit', type: 'checkbox', ignore: true, show: () => false },
];

export default function DriverForm() {
  const { id } = useParams();
  const isEdit = !!id;
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { options } = useLookups(['vehicles', 'departments']);
  const { data, loading, error, reload } = useFetch(`/drivers/${id}`, { enabled: isEdit });
  const [temp, setTemp] = useState(null);

  if (isEdit && error) return <ErrorCard onRetry={() => reload()} />;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(temp.password);
      toast.success(t('users.copied'));
    } catch {
      /* ignore */
    }
  };

  return (
    <>
      <PageHeader title={t(isEdit ? 'drv.edit' : 'drv.add')} subtitle={isEdit && data ? data.driver.full_name : t('drv.addSubtitle')} />
      <div className="card max-w-4xl p-6">
        {isEdit && loading ? (
          <Skeleton className="h-96 w-full" />
        ) : (
          <DynamicForm
            fields={FIELDS}
            initial={isEdit ? { ...data.driver, _edit: true } : {}}
            existing={isEdit ? data.driver : null}
            options={options}
            onCancel={() => navigate(-1)}
            onSubmit={async (payload) => {
              if (isEdit) {
                await api.put(`/drivers/${id}`, payload);
                toast.success(t('common.updated'));
                navigate(`/drivers/${id}`);
                return;
              }
              const { data: res } = await api.post('/drivers', payload);
              toast.success(t('common.created'));
              if (res.tempPassword) setTemp({ id: res.id, password: res.tempPassword });
              else navigate(`/drivers/${res.id}`);
            }}
          />
        )}
      </div>

      <Modal open={!!temp} onClose={() => navigate(`/drivers/${temp.id}`)} title={t('users.tempPasswordTitle')} size="sm">
        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{t('users.tempPasswordMsg')}</p>
        <div className="flex items-center gap-2">
          <code className="flex-1 rounded-lg bg-slate-100 px-3 py-2 font-mono text-sm dark:bg-slate-900">{temp?.password}</code>
          <button type="button" className="btn-secondary" onClick={copy}>
            <Copy className="h-4 w-4" /> {t('users.copy')}
          </button>
        </div>
        <div className="mt-5 flex justify-end">
          <button type="button" className="btn-primary" onClick={() => navigate(`/drivers/${temp.id}`)}>
            {t('common.close')}
          </button>
        </div>
      </Modal>
    </>
  );
}