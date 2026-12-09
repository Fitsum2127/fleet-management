import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Wrench, Clock, Ban, Flag, Pencil, Trash2, Check, X, Plus, Receipt } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useLookups } from '../../hooks/useLookups.js';
import { formatDate, formatDateTime, money, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import DetailGrid from '../../components/ui/DetailGrid.jsx';
import ActionButton from '../../components/ui/ActionButton.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const MECH = ['system_admin', 'fleet_manager', 'mechanic'];
const MANAGER = ['system_admin', 'fleet_manager'];
const FINANCE = ['system_admin', 'finance'];
const OPEN = ['reported', 'in_garage', 'waiting_parts'];

export default function MaintenanceDetails() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useFetch(`/maintenance/${id}`);
  const { options } = useLookups(['parts', 'vendors']);
  const [askDelete, setAskDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  if (error && !data) return <ErrorCard onRetry={() => reload()} />;
  if (loading || !data) return <Skeleton className="h-96 w-full" />;

  const { work_order: w, parts, quotes } = data;
  const mech = MECH.includes(user.role);
  const open = OPEN.includes(w.status);
  const refresh = () => reload(true);
  const lowest = quotes.length ? Math.min(...quotes.map((q) => Number(q.amount))) : null;

  const removeOrder = async () => {
    setBusy(true);
    try {
      await api.delete(`/maintenance/${id}`);
      toast.success(t('common.deleted'));
      navigate('/maintenance');
    } catch (err) {
      toast.error(getErrorMessage(err, t));
      setBusy(false);
      setAskDelete(false);
    }
  };

  const statusAction = (status, label, icon, variant, confirm) => ({
    key: `st-${status}`,
    label,
    icon,
    variant,
    success: 'maint.statusChanged',
    ...(confirm ? { confirm } : {}),
    request: () => ({ method: 'patch', url: `/maintenance/${id}/status`, data: { status } }),
  });

  const completeAction = {
    key: 'complete',
    label: 'maint.complete',
    icon: Flag,
    variant: 'success',
    success: 'maint.completed',
    form: {
      title: 'maint.completeTitle', size: 'sm', columns: 1, submitLabel: 'maint.complete',
      initial: (row) => ({ labor_cost: row.labor_cost, odometer: row.odometer ?? row.current_odometer }),
      fields: [
        { name: 'labor_cost', label: 'maint.f.labor', type: 'number', min: 0 },
        { name: 'odometer', label: 'maint.f.odometer', type: 'number', min: 0, step: 1 },
      ],
    },
    request: (row, v) => ({ method: 'post', url: `/maintenance/${id}/complete`, data: v }),
  };

  const editAction = {
    key: 'edit',
    label: 'common.edit',
    icon: Pencil,
    variant: 'secondary',
    success: 'common.updated',
    form: {
      title: 'maint.editTitle', size: 'lg', columns: 2, submitLabel: 'common.save',
      initial: (row) => ({ ...row }),
      fields: [
        { name: 'title', label: 'maint.f.title', required: true, maxLength: 200, span: 2 },
        { name: 'description', label: 'maint.f.description', type: 'textarea', rows: 3 },
        { name: 'priority', label: 'maint.f.priority', type: 'select', options: ['low', 'normal', 'high', 'urgent'], prefix: 'status' },
        { name: 'odometer', label: 'maint.f.odometer', type: 'number', min: 0, step: 1 },
        { name: 'labor_cost', label: 'maint.f.labor', type: 'number', min: 0 },
        { name: 'vendor_id', label: 'maint.f.vendor', type: 'select', lookup: 'vendors' },
        { name: 'is_external', label: 'maint.f.external', type: 'checkbox', checkboxLabel: 'maint.f.external' },
        { name: 'external_cost', label: 'maint.f.externalCost', type: 'number', min: 0, hint: 'maint.f.externalHint' },
      ],
    },
    request: (row, v) => ({ method: 'put', url: `/maintenance/${id}`, data: v }),
  };

  const financeApprove = {
    key: 'fin-approve',
    label: 'maint.finApprove',
    icon: Check,
    variant: 'success',
    success: 'maint.finApproved',
    confirm: { title: 'maint.finApproveTitle', message: 'maint.finApproveMsg', params: { amount: money(w.external_cost) } },
    request: () => ({ method: 'patch', url: `/maintenance/${id}/finance`, data: { decision: 'approved' } }),
  };

  const financeReject = {
    key: 'fin-reject',
    label: 'maint.finReject',
    icon: X,
    variant: 'danger',
    success: 'maint.finRejected',
    form: {
      title: 'maint.finRejectTitle', size: 'sm', columns: 1, submitLabel: 'maint.finReject',
      fields: [{ name: 'note', label: 'common.reason', type: 'textarea', required: true, maxLength: 500 }],
    },
    request: (row, v) => ({ method: 'patch', url: `/maintenance/${id}/finance`, data: { decision: 'rejected', note: v.note } }),
  };

  const addPartAction = {
    key: 'add-part',
    label: 'maint.addPart',
    icon: Plus,
    variant: 'primary',
    success: 'maint.partAdded',
    form: {
      title: 'maint.addPart', size: 'sm', columns: 1, submitLabel: 'common.add',
      fields: [
        { name: 'part_id', label: 'maint.f.part', type: 'select', lookup: 'parts', required: true },
        { name: 'quantity', label: 'maint.f.quantity', type: 'number', min: 1, step: 1, required: true, default: 1 },
      ],
    },
    request: (row, v) => ({ method: 'post', url: `/maintenance/${id}/parts`, data: v }),
  };

  const removePartAction = {
    key: 'rm-part',
    label: 'common.remove',
    icon: Trash2,
    variant: 'danger',
    iconOnly: true,
    success: 'maint.partRemoved',
    confirm: { title: 'maint.removePartTitle', message: 'maint.removePartMsg' },
    request: (row) => ({ method: 'delete', url: `/maintenance/${id}/parts/${row.id}` }),
  };

  const addQuoteAction = {
    key: 'add-quote',
    label: 'maint.addQuote',
    icon: Plus,
    variant: 'primary',
    success: 'maint.quoteAdded',
    form: {
      title: 'maint.addQuote', size: 'md', columns: 1, submitLabel: 'common.add',
      fields: [
        { name: 'vendor_id', label: 'maint.f.vendor', type: 'select', lookup: 'vendors', required: true },
        { name: 'amount', label: 'maint.f.amount', type: 'number', min: 0.01, required: true },
        { name: 'details', label: 'maint.f.details', type: 'textarea', rows: 2, maxLength: 500 },
        { name: 'warranty_start', label: 'maint.f.warrantyStart', type: 'date' },
        {
          name: 'warranty_end', label: 'maint.f.warrantyEnd', type: 'date',
          validate: (v, vals) => (vals.warranty_start && v < vals.warranty_start ? 'maint.warrantyOrder' : null),
        },
      ],
    },
    request: (row, v) => ({ method: 'post', url: `/maintenance/${id}/quotes`, data: v }),
  };

  const approveQuoteAction = {
    key: 'approve-quote',
    label: 'maint.approveQuote',
    icon: Check,
    variant: 'success',
    iconOnly: true,
    success: 'maint.quoteApproved',
    confirm: { title: 'maint.approveQuoteTitle', message: 'maint.approveQuoteMsg' },
    request: (row) => ({ method: 'post', url: `/maintenance/quotes/${row.id}/approve` }),
  };

  const deleteQuoteAction = {
    key: 'del-quote',
    label: 'common.delete',
    icon: Trash2,
    variant: 'danger',
    iconOnly: true,
    success: 'maint.quoteDeleted',
    confirm: { title: 'maint.deleteQuoteTitle', message: 'maint.deleteQuoteMsg' },
    request: (row) => ({ method: 'delete', url: `/maintenance/quotes/${row.id}` }),
  };

  const details = [
    {
      label: 'maint.f.vehicle',
      value: (
        <Link to={`/vehicles/${w.vehicle_id}`} className="text-blue-700 hover:underline dark:text-blue-400">
          {w.plate_number} · {w.make} {w.model}
        </Link>
      ),
    },
    { label: 'maint.f.type', value: t(`orderType.${w.order_type}`) },
    { label: 'maint.f.priority', value: <StatusBadge status={w.priority} /> },
    { label: 'maint.d.reporter', value: w.reporter_name },
    { label: 'maint.d.mechanic', value: w.mechanic_name },
    {
      label: 'maint.d.vendor',
      value: w.vendor_id ? (
        <Link to={`/vendors/${w.vendor_id}`} className="text-blue-700 hover:underline dark:text-blue-400">
          {w.vendor_name}
        </Link>
      ) : null,
    },
    { label: 'maint.f.odometer', value: w.odometer !== null ? `${num(w.odometer, 0)} km` : null },
    { label: 'maint.d.opened', value: formatDateTime(w.opened_at) },
    { label: 'maint.d.completedAt', value: w.completed_at ? formatDateTime(w.completed_at) : null },
    { label: 'common.description', value: w.description, span: 2 },
  ];

  const costs = [
    { label: 'maint.cost.labor', value: money(w.labor_cost) },
    { label: 'maint.cost.parts', value: money(w.parts_cost) },
    { label: 'maint.cost.external', value: money(w.external_cost) },
    { label: 'maint.cost.total', value: <span className="text-lg font-bold">{money(w.total_cost)}</span> },
    { label: 'maint.cost.finance', value: <StatusBadge status={w.finance_status} /> },
  ];

  return (
    <>
      <PageHeader
        title={w.wo_no}
        subtitle={w.title}
        actions={
          <>
            {mech && open && w.status !== 'in_garage' && (
              <ActionButton row={w} onDone={refresh} action={statusAction('in_garage', 'maint.toGarage', Wrench, 'secondary')} />
            )}
            {mech && open && w.status !== 'waiting_parts' && (
              <ActionButton row={w} onDone={refresh} action={statusAction('waiting_parts', 'maint.toWaiting', Clock, 'secondary')} />
            )}
            {mech && open && <ActionButton row={w} onDone={refresh} options={options} action={editAction} />}
            {mech && open && <ActionButton row={w} onDone={refresh} action={completeAction} />}
            {mech && open && (
              <ActionButton
                row={w}
                onDone={refresh}
                action={statusAction('cancelled', 'maint.cancel', Ban, 'danger', { title: 'maint.cancelTitle', message: 'maint.cancelMsg' })}
              />
            )}
            {FINANCE.includes(user.role) && w.finance_status === 'pending' && (
              <>
                <ActionButton row={w} onDone={refresh} action={financeApprove} />
                <ActionButton row={w} onDone={refresh} action={financeReject} />
              </>
            )}
            {MANAGER.includes(user.role) && ['reported', 'cancelled'].includes(w.status) && (
              <button type="button" className="btn-danger" onClick={() => setAskDelete(true)}>
                <Trash2 className="h-4 w-4" /> {t('common.delete')}
              </button>
            )}
          </>
        }
      />

      {w.finance_status === 'pending' && (
        <div className="mb-6 flex gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <Receipt className="h-5 w-5 shrink-0" /> {t('maint.financeWaiting', { amount: money(w.external_cost) })}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{t('maint.section.details')}</h2>
              <StatusBadge status={w.status} />
            </div>
            <DetailGrid items={details} />
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-700">
              <h2 className="font-semibold">{t('maint.section.parts')}</h2>
              {mech && open && <ActionButton onDone={refresh} options={options} action={addPartAction} />}
            </div>
            {parts.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-400">{t('maint.noParts')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">{t('part.col.partNo')}</th>
                      <th className="px-4 py-3">{t('part.col.name')}</th>
                      <th className="px-4 py-3">{t('maint.f.quantity')}</th>
                      <th className="px-4 py-3 text-right">{t('part.col.unitCost')}</th>
                      <th className="px-4 py-3 text-right">{t('maint.lineTotal')}</th>
                      <th className="px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {parts.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3">{p.part_no}</td>
                        <td className="px-4 py-3 font-medium">{p.part_name}</td>
                        <td className="px-4 py-3">
                          {num(p.quantity, 0)} {p.unit}
                        </td>
                        <td className="px-4 py-3 text-right">{money(p.unit_cost)}</td>
                        <td className="px-4 py-3 text-right font-medium">{money(Number(p.quantity) * Number(p.unit_cost))}</td>
                        <td className="px-4 py-3 text-right">
                          {mech && open && <ActionButton row={p} onDone={refresh} action={removePartAction} />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-700">
              <h2 className="font-semibold">{t('maint.section.quotes')}</h2>
              {mech && open && <ActionButton onDone={refresh} options={options} action={addQuoteAction} />}
            </div>
            {quotes.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-400">{t('maint.noQuotes')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">{t('maint.d.vendor')}</th>
                      <th className="px-4 py-3 text-right">{t('maint.f.amount')}</th>
                      <th className="px-4 py-3">{t('maint.f.details')}</th>
                      <th className="px-4 py-3">{t('maint.warranty')}</th>
                      <th className="px-4 py-3">{t('common.status')}</th>
                      <th className="px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {quotes.map((q) => (
                      <tr key={q.id} className={q.is_approved ? 'bg-emerald-50/60 dark:bg-emerald-500/5' : ''}>
                        <td className="px-4 py-3 font-medium">{q.vendor_name}</td>
                        <td className="px-4 py-3 text-right">
                          {money(q.amount)}
                          {Number(q.amount) === lowest && quotes.length > 1 && (
                            <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                              {t('maint.lowest')}
                            </span>
                          )}
                        </td>
                        <td className="max-w-xs px-4 py-3">{q.details || <span className="text-slate-400">—</span>}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {q.warranty_end ? `${formatDate(q.warranty_start)} → ${formatDate(q.warranty_end)}` : <span className="text-slate-400">—</span>}
                        </td>
                        <td className="px-4 py-3">
                          {q.is_approved ? <StatusBadge status="approved" /> : <span className="text-slate-400">—</span>}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1">
                            {open && MANAGER.includes(user.role) && !q.is_approved && (
                              <ActionButton row={q} onDone={refresh} action={approveQuoteAction} />
                            )}
                            {open && mech && <ActionButton row={q} onDone={refresh} action={deleteQuoteAction} />}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="card p-5">
            <h2 className="mb-4 font-semibold">{t('maint.section.costs')}</h2>
            <DetailGrid items={costs} columns={1} />
          </div>

          {w.photo && (
            <div className="card p-5">
              <h2 className="mb-3 font-semibold">{t('maint.f.photo')}</h2>
              <a href={w.photo} target="_blank" rel="noreferrer">
                <img src={w.photo} alt={w.title} className="w-full rounded-lg object-cover" />
              </a>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={askDelete}
        danger
        loading={busy}
        title={t('common.deleteTitle')}
        message={t('common.deleteMsg', { name: w.wo_no })}
        confirmText={t('common.delete')}
        onConfirm={removeOrder}
        onCancel={() => setAskDelete(false)}
      />
    </>
  );
}