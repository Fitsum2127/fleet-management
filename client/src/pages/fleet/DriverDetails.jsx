import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Pencil, Trash2, UserCircle2, Route, Gauge, Star, Receipt, AlertTriangle, ShieldCheck } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDate, money, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import DetailGrid from '../../components/ui/DetailGrid.jsx';
import ExpiryBadge from '../../components/ui/ExpiryBadge.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const MANAGE = ['system_admin', 'fleet_manager'];

export default function DriverDetails() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useFetch(`/drivers/${id}`);
  const [askDelete, setAskDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  if (error && !data) return <ErrorCard onRetry={() => reload()} />;
  if (loading || !data) return <Skeleton className="h-96 w-full" />;

  const { driver: d, stats, leaves } = data;
  const canManage = MANAGE.includes(user.role);
  const score = Number(d.safety_score);
  const scoreColor = score >= 80 ? 'green' : score >= 60 ? 'amber' : 'red';

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/drivers/${id}`);
      toast.success(t('common.deleted'));
      navigate('/drivers');
    } catch (err) {
      toast.error(getErrorMessage(err, t));
      setBusy(false);
      setAskDelete(false);
    }
  };

  const info = [
    { label: 'common.email', value: d.email },
    { label: 'common.phone', value: d.phone },
    { label: 'drv.f.employeeId', value: d.employee_id },
    { label: 'drv.f.hireDate', value: formatDate(d.hire_date) },
    { label: 'drv.f.license', value: d.license_number },
    { label: 'drv.f.grade', value: d.license_grade },
    { label: 'drv.f.licenseExpiry', value: (<span className="flex flex-wrap items-center gap-2">{formatDate(d.license_expiry)} <ExpiryBadge days={d.license_days_left} /></span>) },
    {
      label: 'drv.f.vehicle',
      value: d.assigned_vehicle_id ? (
        <Link to={`/vehicles/${d.assigned_vehicle_id}`} className="text-blue-700 hover:underline dark:text-blue-400">
          {d.vehicle_plate}
        </Link>
      ) : null,
    },
    { label: 'drv.f.address', value: d.address, span: 2 },
  ];

  return (
    <>
      <PageHeader
        title={d.full_name}
        subtitle={d.employee_id}
        actions={
          canManage && (
            <>
              <Link to={`/drivers/${id}/edit`} className="btn-primary">
                <Pencil className="h-4 w-4" /> {t('common.edit')}
              </Link>
              <button type="button" className="btn-danger" onClick={() => setAskDelete(true)}>
                <Trash2 className="h-4 w-4" /> {t('common.delete')}
              </button>
            </>
          )
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard title={t('drv.stats.score')} value={`${num(score, 0)} / 100`} icon={ShieldCheck} color={scoreColor} />
        <StatCard title={t('drv.stats.trips')} value={stats.trips} icon={Route} color="blue" />
        <StatCard title={t('drv.stats.km')} value={num(stats.km, 0)} icon={Gauge} color="blue" />
        <StatCard
          title={t('drv.stats.rating', { reviews: stats.reviews })}
          value={stats.avg_rating === null ? '—' : `${stats.avg_rating} / 5`}
          icon={Star}
          color="amber"
        />
        <StatCard title={t('drv.stats.fines')} value={`${stats.fines_count} · ${money(stats.fines_amount)}`} icon={Receipt} color="amber" />
        <StatCard title={t('drv.stats.incidents')} value={stats.incidents} icon={AlertTriangle} color="red" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-5 text-center">
          {d.photo ? (
            <img src={d.photo} alt={d.full_name} className="mx-auto h-48 w-48 rounded-full object-cover" />
          ) : (
            <UserCircle2 className="mx-auto h-40 w-40 text-slate-300 dark:text-slate-600" />
          )}
          <p className="mt-3 text-lg font-bold">{d.full_name}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <StatusBadge status={d.status} />
            {d.on_leave_today && (
              <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-700 dark:bg-purple-500/20 dark:text-purple-300">
                {t('drv.onLeave')}
              </span>
            )}
          </div>
        </div>

        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-4 font-semibold">{t('drv.section.info')}</h2>
          <DetailGrid items={info} />
        </div>
      </div>

      <div className="card mt-6 overflow-hidden">
        <div className="border-b border-slate-200 p-4 font-semibold dark:border-slate-700">{t('drv.section.leaves')}</div>
        {leaves.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">{t('drv.noLeaves')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">{t('common.type')}</th>
                  <th className="px-4 py-3">{t('common.from')}</th>
                  <th className="px-4 py-3">{t('common.to')}</th>
                  <th className="px-4 py-3">{t('common.status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {leaves.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3">{t(`leaveType.${l.leave_type}`)}</td>
                    <td className="px-4 py-3">{formatDate(l.start_date)}</td>
                    <td className="px-4 py-3">{formatDate(l.end_date)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={l.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={askDelete}
        danger
        loading={busy}
        title={t('common.deleteTitle')}
        message={t('common.deleteMsg', { name: d.full_name })}
        confirmText={t('common.delete')}
        onConfirm={remove}
        onCancel={() => setAskDelete(false)}
      />
    </>
  );
}