import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Pencil, Trash2, RefreshCw, Truck, FileText, ExternalLink, AlertTriangle } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { localName } from '../../utils/helpers.js';
import { formatDate, money, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import DetailGrid from '../../components/ui/DetailGrid.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import ActionButton from '../../components/ui/ActionButton.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import ExpiryBadge from '../../components/ui/ExpiryBadge.jsx';
import FeedbackQr from '../../components/ui/FeedbackQr.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const MANAGE = ['system_admin', 'fleet_manager'];

export default function VehicleDetails() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useFetch(`/vehicles/${id}`);
  const [tab, setTab] = useState('overview');
  const [askDelete, setAskDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  if (error && !data) return <ErrorCard onRetry={() => reload()} />;
  if (loading || !data) return <Skeleton className="h-96 w-full" />;

  const { vehicle: v, documents, stats } = data;
  const canManage = MANAGE.includes(user.role);

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/vehicles/${id}`);
      toast.success(t('common.deleted'));
      navigate('/vehicles');
    } catch (err) {
      toast.error(getErrorMessage(err, t));
      setBusy(false);
      setAskDelete(false);
    }
  };

  const overview = [
    { label: 'veh.f.make', value: v.make },
    { label: 'veh.f.model', value: v.model },
    { label: 'veh.f.year', value: v.year },
    { label: 'veh.f.type', value: t(`vehicleType.${v.vehicle_type}`) },
    { label: 'veh.f.seats', value: v.seats },
    { label: 'veh.f.fuelType', value: t(`fuelType.${v.fuel_type}`) },
    { label: 'veh.f.tank', value: `${num(v.tank_capacity)} L` },
    { label: 'veh.f.chassis', value: v.chassis_number },
    { label: 'veh.f.engine', value: v.engine_number },
    { label: 'common.department', value: localName(v, 'department_name', i18n.language) },
    { label: 'veh.f.odometer', value: `${num(v.current_odometer, 0)} km` },
    { label: 'veh.f.purchaseDate', value: formatDate(v.purchase_date) },
    { label: 'common.notes', value: v.notes, span: 2 },
  ];

  const cost = [
    { label: 'veh.f.purchasePrice', value: money(v.purchase_price) },
    { label: 'veh.f.salvage', value: money(v.salvage_value) },
    { label: 'veh.f.life', value: `${v.useful_life_years} ${t('veh.years')}` },
    { label: 'veh.cost.age', value: `${num(v.age_years)} ${t('veh.years')}` },
    { label: 'veh.cost.annual', value: money(v.annual_depreciation) },
    { label: 'veh.cost.accumulated', value: money(v.accumulated_depreciation) },
    { label: 'veh.cost.bookValue', value: money(v.book_value) },
    { label: 'veh.cost.maintenance', value: money(v.maintenance_cost) },
  ];

  const tabs = [
    { key: 'overview', label: 'veh.tab.overview' },
    { key: 'documents', label: 'veh.tab.documents', count: documents.length },
    { key: 'cost', label: 'veh.tab.cost' },
    { key: 'qr', label: 'veh.tab.qr' },
  ];

  return (
    <>
      <PageHeader
        title={v.plate_number}
        subtitle={`${v.make} ${v.model}`}
        actions={
          canManage && (
            <>
              <ActionButton
                row={v}
                onDone={() => reload(true)}
                action={{
                  key: 'status',
                  label: 'veh.changeStatus',
                  icon: RefreshCw,
                  variant: 'secondary',
                  success: 'veh.statusChanged',
                  form: {
                    title: 'veh.changeStatus',
                    size: 'sm',
                    initial: (row) => ({ status: row.status === 'in_use' ? '' : row.status }),
                    fields: [
                      {
                        name: 'status', label: 'common.status', type: 'select', required: true, prefix: 'status',
                        options: ['available', 'under_maintenance', 'out_of_service'],
                      },
                    ],
                  },
                  request: (row, values) => ({ method: 'patch', url: `/vehicles/${row.id}/status`, data: values }),
                }}
              />
              <Link to={`/vehicles/${id}/edit`} className="btn-primary">
                <Pencil className="h-4 w-4" /> {t('common.edit')}
              </Link>
              <button type="button" className="btn-danger" onClick={() => setAskDelete(true)}>
                <Trash2 className="h-4 w-4" /> {t('common.delete')}
              </button>
            </>
          )
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title={t('veh.stats.trips')} value={stats.trips} icon={Truck} color="blue" />
        <StatCard title={t('veh.stats.km')} value={num(stats.km, 0)} icon={Truck} color="green" />
        <StatCard title={t('veh.stats.fuelCost')} value={money(stats.fuel_cost)} icon={Truck} color="amber" />
        <StatCard title={t('veh.stats.maintenanceCost')} value={money(stats.maintenance_cost)} icon={Truck} color="red" />
      </div>

      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="card p-5 text-center">
            {v.photo ? (
              <img src={v.photo} alt={v.plate_number} className="mx-auto h-48 w-full rounded-lg object-cover" />
            ) : (
              <div className="mx-auto flex h-48 w-full items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-900/50">
                <Truck className="h-16 w-16 text-slate-300 dark:text-slate-600" />
              </div>
            )}
            <p className="mt-4 text-lg font-bold">{v.plate_number}</p>
            <div className="mt-2">
              <StatusBadge status={v.status} />
            </div>
          </div>
          <div className="card p-5 lg:col-span-2">
            <DetailGrid items={overview} />
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-slate-700">
            <h2 className="font-semibold">{t('veh.tab.documents')}</h2>
            {['system_admin', 'fleet_manager', 'finance', 'mechanic'].includes(user.role) && (
              <Link to={`/vehicle-documents?vehicle_id=${id}`} className="btn-secondary">
                <ExternalLink className="h-4 w-4" /> {t('veh.manageDocs')}
              </Link>
            )}
          </div>
          {documents.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-400">{t('veh.noDocs')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">{t('doc.col.type')}</th>
                    <th className="px-4 py-3">{t('doc.col.number')}</th>
                    <th className="px-4 py-3">{t('doc.col.expires')}</th>
                    <th className="px-4 py-3">{t('common.status')}</th>
                    <th className="px-4 py-3">{t('doc.col.file')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {documents.map((dc) => (
                    <tr key={dc.id}>
                      <td className="px-4 py-3">{t(`docType.${dc.doc_type}`)}</td>
                      <td className="px-4 py-3">{dc.doc_number || '—'}</td>
                      <td className="px-4 py-3">{formatDate(dc.expiry_date)}</td>
                      <td className="px-4 py-3">
                        <ExpiryBadge days={dc.days_left} />
                      </td>
                      <td className="px-4 py-3">
                        {dc.file_path ? (
                          <a href={dc.file_path} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-700 hover:underline dark:text-blue-400">
                            <FileText className="h-4 w-4" /> {t('doc.view')}
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'cost' && (
        <div className="space-y-4">
          {v.recommend_disposal && (
            <div className="flex gap-3 rounded-lg border border-red-300 bg-red-50 p-4 text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">{t('veh.disposalTitle')}</p>
                <p className="text-sm">{t('veh.disposalText')}</p>
                <ul className="mt-1 list-disc pl-5 text-sm">
                  {(v.disposal_reasons || []).map((r) => (
                    <li key={r}>{t(`veh.reason.${r}`)}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <div className="card p-5">
            <DetailGrid items={cost} columns={3} />
          </div>
        </div>
      )}

      {tab === 'qr' && (
        <div className="card p-6">
          <FeedbackQr title={v.plate_number} subtitle={`${v.make} ${v.model}`} path={`/feedback?vehicle=${v.id}`} />
        </div>
      )}

      <ConfirmDialog
        open={askDelete}
        danger
        loading={busy}
        title={t('common.deleteTitle')}
        message={t('common.deleteMsg', { name: v.plate_number })}
        confirmText={t('common.delete')}
        onConfirm={remove}
        onCancel={() => setAskDelete(false)}
      />
    </>
  );
}