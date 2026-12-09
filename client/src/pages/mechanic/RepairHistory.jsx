import { useTranslation } from 'react-i18next';
import { Wrench, Wallet, Calculator } from 'lucide-react';
import { usePaged } from '../../hooks/usePaged.js';
import { useFetch } from '../../hooks/useFetch.js';
import { useLookups } from '../../hooks/useLookups.js';
import { money } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import FilterBar from '../../components/ui/FilterBar.jsx';
import ServerTable from '../../components/ui/ServerTable.jsx';

export default function RepairHistory() {
  const { t, i18n } = useTranslation();
  const paged = usePaged('/maintenance', { initialParams: { status: 'completed' }, pageSize: 10 });
  const { options } = useLookups(['vehicles']);

  const clean = {};
  Object.entries(paged.params).forEach(([k, v]) => {
    if (v !== '' && v !== null && v !== undefined) clean[k] = v;
  });
  const totals = useFetch('/maintenance', { params: { ...clean, status: 'completed', limit: 100 } });

  const rows = totals.data?.data || [];
  const count = totals.data?.meta?.total ?? 0;
  const sum = rows.reduce((s, r) => s + Number(r.total_cost), 0);
  const average = rows.length ? sum / rows.length : 0;
  const partial = count > rows.length;

  const columns = [
    { key: 'completed_at', header: 'repair.col.completed', type: 'date', nowrap: true },
    { key: 'wo_no', header: 'maint.col.order', link: (r) => `/maintenance/${r.id}`, sub: (r) => r.title },
    { key: 'plate_number', header: 'maint.col.vehicle', sub: (r) => `${r.make} ${r.model}` },
    { key: 'order_type', header: 'maint.col.type', type: 'i18n', prefix: 'orderType' },
    { key: 'mechanic_name', header: 'maint.col.mechanic' },
    { key: 'labor_cost', header: 'repair.col.labor', type: 'money', nowrap: true, align: 'right' },
    { key: 'parts_cost', header: 'repair.col.parts', type: 'money', nowrap: true, align: 'right' },
    { key: 'external_cost', header: 'repair.col.external', type: 'money', nowrap: true, align: 'right' },
    { key: 'total_cost', header: 'maint.col.total', type: 'money', nowrap: true, align: 'right' },
  ];

  return (
    <>
      <PageHeader title={t('menu.repairHistory')} subtitle={t('repair.subtitle')} />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard loading={totals.loading} title={t('repair.stat.count')} value={count} icon={Wrench} color="blue" />
        <StatCard loading={totals.loading} title={t('repair.stat.total')} value={money(sum)} icon={Wallet} color="amber" />
        <StatCard loading={totals.loading} title={t('repair.stat.average')} value={money(average)} icon={Calculator} color="green" />
      </div>
      {partial && <p className="-mt-3 mb-4 text-xs text-slate-400">{t('repair.limited', { max: rows.length, total: count })}</p>}

      <FilterBar
        params={paged.params}
        onChange={paged.setFilter}
        onReset={paged.resetFilters}
        options={options}
        searchPlaceholder="maint.search"
        filters={[
          { key: 'vehicle_id', label: 'maint.col.vehicle', lookup: 'vehicles' },
          { key: 'order_type', label: 'maint.col.type', options: ['preventive', 'corrective', 'breakdown'], prefix: 'orderType' },
          { key: 'from', label: 'common.from', type: 'date' },
          { key: 'to', label: 'common.to', type: 'date' },
        ]}
      />

      <ServerTable
        columns={columns}
        data={paged.data}
        loading={paged.loading}
        meta={paged.meta}
        onPage={paged.setPage}
        onLimit={paged.setLimit}
        ctx={{ t, lang: i18n.language }}
        empty={t('repair.empty')}
      />
    </>
  );
}