import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Pencil, Trash2, PackagePlus, PackageMinus, PackageSearch, ShoppingCart, History as HistoryIcon } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useLookups } from '../../hooks/useLookups.js';
import { formatDateTime, money, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StockBadge from '../../components/ui/StockBadge.jsx';
import DetailGrid from '../../components/ui/DetailGrid.jsx';
import ActionButton from '../../components/ui/ActionButton.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const EDIT = ['system_admin', 'mechanic', 'storekeeper'];
const STORE = ['system_admin', 'storekeeper'];
const BUY = ['system_admin', 'storekeeper', 'mechanic'];

export default function PartDetails() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useFetch(`/parts/${id}`);
  const { options } = useLookups(['openWorkOrders']);
  const [askDelete, setAskDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  if (error && !data) return <ErrorCard onRetry={() => reload()} />;
  if (loading || !data) return <Skeleton className="h-96 w-full" />;

  const { part: p, movements, total_used: used } = data;
  const refresh = () => reload(true);
  const qty = Number(p.quantity);
  const min = Number(p.min_level);
  const barPercent = Math.min((qty / Math.max(min * 2, 1)) * 100, 100);
  const barColor = qty <= 0 ? 'bg-red-500' : qty <= min ? 'bg-amber-500' : 'bg-emerald-500';

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/parts/${id}`);
      toast.success(t('common.deleted'));
      navigate('/inventory');
    } catch (err) {
      toast.error(getErrorMessage(err, t));
      setBusy(false);
      setAskDelete(false);
    }
  };

  const stockIn = {
    key: 'in',
    label: 'part.stockIn',
    icon: PackagePlus,
    variant: 'success',
    success: 'stock.inDone',
    form: {
      title: 'part.stockIn', size: 'sm', columns: 1, submitLabel: 'part.stockIn',
      fields: [
        { name: 'quantity', label: 'stock.f.quantity', type: 'number', min: 1, step: 1, required: true },
        { name: 'unit_cost', label: 'stock.f.unitCost', type: 'number', min: 0, hint: 'stock.f.unitCostHint' },
        { name: 'note', label: 'stock.f.note', maxLength: 255 },
      ],
    },
    request: (row, v) => ({ method: 'post', url: `/parts/${id}/stock-in`, data: v }),
  };

  const stockOut = {
    key: 'out',
    label: 'part.stockOut',
    icon: PackageMinus,
    variant: 'secondary',
    success: 'stock.outDone',
    form: {
      title: 'part.stockOut', size: 'sm', columns: 1, submitLabel: 'part.stockOut',
      fields: [
        { name: 'quantity', label: 'stock.f.quantity', type: 'number', min: 1, step: 1, required: true },
        { name: 'note', label: 'stock.f.note', maxLength: 255 },
      ],
    },
    request: (row, v) => ({ method: 'post', url: `/parts/${id}/stock-out`, data: v }),
  };

  const requestPart = {
    key: 'request',
    label: 'part.requestAction',
    icon: PackageSearch,
    variant: 'primary',
    success: 'part.requested',
    form: {
      title: 'part.requestAction', size: 'sm', columns: 1, submitLabel: 'part.requestAction',
      fields: [
        { name: 'quantity', label: 'preq.f.quantity', type: 'number', min: 1, step: 1, required: true, default: 1 },
        { name: 'work_order_id', label: 'preq.f.workOrder', type: 'select', lookup: 'openWorkOrders' },
        { name: 'note', label: 'preq.f.note', maxLength: 255 },
      ],
    },
    request: (row, v) => ({ method: 'post', url: '/parts-requests', data: { ...v, part_id: Number(id) } }),
  };

  const purchase = {
    key: 'purchase',
    label: 'part.purchaseAction',
    icon: ShoppingCart,
    variant: 'secondary',
    success: 'purch.created',
    form: {
      title: 'part.purchaseAction', size: 'sm', columns: 1, submitLabel: 'part.purchaseAction',
      initial: () => ({ estimated_cost: '' }),
      fields: [
        { name: 'quantity', label: 'purch.f.quantity', type: 'number', min: 1, step: 1, required: true, default: Math.max(min * 2 - qty, 1) },
        { name: 'estimated_cost', label: 'purch.f.cost', type: 'number', min: 0, hint: 'purch.f.costHint' },
        { name: 'note', label: 'purch.f.note', maxLength: 255 },
      ],
    },
    request: (row, v) => ({ method: 'post', url: '/purchase-requests', data: { ...v, part_id: Number(id), item_name: p.name } }),
  };

  const info = [
    { label: 'part.f.partNo', value: p.part_no },
    { label: 'part.f.category', value: p.category },
    { label: 'part.f.unit', value: p.unit },
    { label: 'part.f.location', value: p.location },
    { label: 'part.f.unitCost', value: money(p.unit_cost) },
    { label: 'part.d.stockValue', value: money(qty * Number(p.unit_cost)) },
    { label: 'part.d.totalUsed', value: `${num(used, 0)} ${p.unit}` },
    { label: 'part.d.updated', value: formatDateTime(p.updated_at) },
  ];

  return (
    <>
      <PageHeader
        title={p.name}
        subtitle={p.part_no}
        actions={
          <>
            {STORE.includes(user.role) && <ActionButton row={p} onDone={refresh} action={stockIn} />}
            {STORE.includes(user.role) && <ActionButton row={p} onDone={refresh} action={stockOut} />}
            {user.role === 'mechanic' && <ActionButton row={p} onDone={refresh} options={options} action={requestPart} />}
            {BUY.includes(user.role) && <ActionButton row={p} onDone={refresh} action={purchase} />}
            {EDIT.includes(user.role) && (
              <Link to={`/inventory/${id}/edit`} className="btn-secondary">
                <Pencil className="h-4 w-4" /> {t('common.edit')}
              </Link>
            )}
            {STORE.includes(user.role) && (
              <button type="button" className="btn-danger" onClick={() => setAskDelete(true)}>
                <Trash2 className="h-4 w-4" /> {t('common.delete')}
              </button>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-5">
          <h2 className="mb-3 font-semibold">{t('part.d.stockLevel')}</h2>
          <p className="text-4xl font-bold">
            {num(qty, 0)} <span className="text-lg font-medium text-slate-500">{p.unit}</span>
          </p>
          <div className="my-3 h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
            <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${barPercent}%` }} />
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500 dark:text-slate-400">{t('part.d.minimum', { min })}</span>
            <StockBadge quantity={qty} min={min} />
          </div>
        </div>

        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-4 font-semibold">{t('part.d.info')}</h2>
          <DetailGrid items={info} />
        </div>
      </div>

      <div className="card mt-6 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-700">
          <h2 className="font-semibold">{t('part.d.recent')}</h2>
          <Link to={`/stock-history?part=${p.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline dark:text-blue-400">
            <HistoryIcon className="h-4 w-4" /> {t('part.d.viewAll')}
          </Link>
        </div>
        {movements.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">{t('part.d.noMovements')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">{t('stock.col.date')}</th>
                  <th className="px-4 py-3">{t('stock.col.type')}</th>
                  <th className="px-4 py-3">{t('stock.col.quantity')}</th>
                  <th className="px-4 py-3">{t('stock.col.unitCost')}</th>
                  <th className="px-4 py-3">{t('stock.col.reference')}</th>
                  <th className="px-4 py-3">{t('stock.col.user')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap px-4 py-3">{formatDateTime(m.created_at)}</td>
                    <td className="px-4 py-3">
                      <span className={m.movement_type === 'in' ? 'font-semibold text-emerald-600' : 'font-semibold text-amber-600'}>
                        {t(`movement.${m.movement_type}`)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {m.movement_type === 'in' ? '+' : '−'}
                      {num(m.quantity, 0)}
                    </td>
                    <td className="px-4 py-3">{money(m.unit_cost)}</td>
                    <td className="px-4 py-3">
                      {m.reference_type ? t(`stock.ref.${m.reference_type}`, { defaultValue: m.reference_type }) : '—'}
                      {m.reference_id ? ` #${m.reference_id}` : ''}
                      {m.note && <p className="text-xs text-slate-400">{m.note}</p>}
                    </td>
                    <td className="px-4 py-3">{m.user_name || '—'}</td>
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
        message={t('common.deleteMsg', { name: `${p.part_no} - ${p.name}` })}
        confirmText={t('common.delete')}
        onConfirm={remove}
        onCancel={() => setAskDelete(false)}
      />
    </>
  );
}