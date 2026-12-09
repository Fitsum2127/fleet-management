import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PackagePlus, PackageMinus, Info } from 'lucide-react';
import api from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { usePaged } from '../../hooks/usePaged.js';
import { useLookups } from '../../hooks/useLookups.js';
import { num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import DynamicForm from '../../components/ui/DynamicForm.jsx';
import ServerTable from '../../components/ui/ServerTable.jsx';
import { movementColumns } from './movementColumns.jsx';

export default function StockMovement({ mode }) {
  const isIn = mode === 'in';
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const [query] = useSearchParams();
  const parts = useFetch('/parts', { params: { limit: 100 } });
  const wo = useLookups(['openWorkOrders']);
  const paged = usePaged('/parts/movements', { initialParams: { movement_type: mode }, pageSize: 10 });
  const [formKey, setFormKey] = useState(0);

  const partOptions = (parts.data?.data || []).map((p) => ({
    value: String(p.id),
    label: `${p.part_no} - ${p.name} (${num(p.quantity, 0)} ${p.unit})`,
  }));
  const orderOptions = wo.options.openWorkOrders || [];
  const hasOrders = orderOptions.length > 0;

  const fields = [
    { name: 'part_id', label: 'stock.f.part', type: 'select', lookup: 'parts', required: true },
    { name: 'quantity', label: 'stock.f.quantity', type: 'number', min: 1, step: 1, required: true },
    ...(isIn
      ? [{ name: 'unit_cost', label: 'stock.f.unitCost', type: 'number', min: 0, hint: 'stock.f.unitCostHint' }]
      : [{ name: 'work_order_id', label: 'stock.f.workOrder', type: 'select', lookup: 'openWorkOrders', hint: 'stock.f.workOrderHint', show: () => hasOrders }]),
    { name: 'note', label: 'stock.f.note', maxLength: 255 },
  ];

  return (
    <>
      <PageHeader title={t(isIn ? 'menu.stockIn' : 'menu.stockOut')} subtitle={t(isIn ? 'stock.inSubtitle' : 'stock.outSubtitle')} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card h-fit p-5">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            {isIn ? <PackagePlus className="h-5 w-5 text-emerald-600" /> : <PackageMinus className="h-5 w-5 text-amber-600" />}
            {t(isIn ? 'stock.formIn' : 'stock.formOut')}
          </h2>
          <DynamicForm
            key={formKey}
            fields={fields}
            columns={1}
            initial={{ part_id: query.get('part') || '' }}
            options={{ parts: partOptions, openWorkOrders: orderOptions }}
            submitLabel={isIn ? 'stock.submitIn' : 'stock.submitOut'}
            onCancel={() => setFormKey((k) => k + 1)}
            onSubmit={async (payload, values) => {
              await api.post(`/parts/${values.part_id}/stock-${mode}`, payload);
              toast.success(t(isIn ? 'stock.inDone' : 'stock.outDone'));
              setFormKey((k) => k + 1);
              parts.reload(true);
              paged.reload();
            }}
          />
          {!isIn && !hasOrders && (
            <p className="mt-4 flex gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Info className="mt-0.5 h-4 w-4 shrink-0" /> {t('stock.noWoHint')}
            </p>
          )}
        </div>

        <div className="lg:col-span-2">
          <h2 className="mb-3 font-semibold">{t(isIn ? 'stock.recentIn' : 'stock.recentOut')}</h2>
          <ServerTable
            columns={movementColumns}
            data={paged.data}
            loading={paged.loading}
            meta={paged.meta}
            onPage={paged.setPage}
            onLimit={paged.setLimit}
            ctx={{ t, lang: i18n.language }}
          />
        </div>
      </div>
    </>
  );
}