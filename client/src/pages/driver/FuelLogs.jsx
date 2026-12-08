import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Fuel, Droplets, Wallet, Gauge, Ticket, Copy } from 'lucide-react';
import api from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { usePaged } from '../../hooks/usePaged.js';
import { useLookups } from '../../hooks/useLookups.js';
import { formatDate, money, nowInput, num, parseDate } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import FilterBar from '../../components/ui/FilterBar.jsx';
import ServerTable from '../../components/ui/ServerTable.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import DynamicForm from '../../components/ui/DynamicForm.jsx';

const pad = (n) => String(n).padStart(2, '0');
const monthOf = (v) => {
  const d = parseDate(v);
  return d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}` : '';
};

export default function FuelLogs() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const paged = usePaged('/fuel', { pageSize: 10 });
  const recent = useFetch('/fuel', { params: { limit: 100 } });
  const vouchers = useFetch('/vouchers', { params: { limit: 20 } });
  const me = useFetch('/drivers/me');
  const { options } = useLookups(['vehicles']);
  const [open, setOpen] = useState(false);

  const month = monthOf(new Date());
  const thisMonth = (recent.data?.data || []).filter((r) => monthOf(r.fuel_date) === month);
  const liters = thisMonth.reduce((s, r) => s + Number(r.liters), 0);
  const cost = thisMonth.reduce((s, r) => s + Number(r.total_cost), 0);
  const effRows = thisMonth.filter((r) => r.km_per_liter !== null && r.km_per_liter !== undefined);
  const efficiency = effRows.length ? effRows.reduce((s, r) => s + Number(r.km_per_liter), 0) / effRows.length : null;

  const voucherList = vouchers.data?.data || [];
  const assigned = me.data?.driver?.assigned_vehicle_id;

  const fields = [
    { name: 'vehicle_id', label: 'fuelPage.f.vehicle', type: 'select', lookup: 'vehicles', required: true },
    {
      name: 'fuel_date', label: 'fuelPage.f.date', type: 'datetime-local', required: true, default: nowInput,
      validate: (v) => (v > nowInput() ? 'errors.futureDate' : null),
    },
    { name: 'liters', label: 'fuelPage.f.liters', type: 'number', min: 0.1, max: 1000, required: true },
    { name: 'price_per_liter', label: 'fuelPage.f.price', type: 'number', min: 0.01, required: true },
    { name: 'odometer', label: 'fuelPage.f.odometer', type: 'number', min: 0, step: 1, required: true },
    { name: 'station', label: 'fuelPage.f.station', maxLength: 120 },
    {
      name: 'voucher_code', label: 'fuelPage.f.voucher', type: 'select', span: 2, hint: 'fuelPage.f.voucherHint',
      options: voucherList.map((v) => ({ value: v.code, label: `${v.code} · ${num(v.liters, 0)} L · ${v.plate_number}` })),
    },
    { name: 'receipt', label: 'fuelPage.f.receipt', type: 'file', accept: 'image/*', capture: 'environment' },
  ];

  const copy = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(t('fuelPage.copied'));
    } catch {
      /* ignore */
    }
  };

  const columns = [
    { key: 'fuel_date', header: 'fuelPage.col.date', type: 'datetime', nowrap: true },
    { key: 'plate_number', header: 'fuelPage.col.vehicle' },
    { key: 'station', header: 'fuelPage.col.station' },
    { key: 'liters', header: 'fuelPage.col.liters', type: 'number' },
    { key: 'price_per_liter', header: 'fuelPage.col.price', type: 'money', nowrap: true },
    { key: 'total_cost', header: 'fuelPage.col.total', type: 'money', nowrap: true },
    { key: 'odometer', header: 'fuelPage.col.odometer', type: 'number', digits: 0 },
    { key: 'km_per_liter', header: 'fuelPage.col.efficiency', type: 'number' },
    {
      key: 'flagged',
      header: 'fuelPage.col.flag',
      render: (r) => (r.flagged ? <StatusBadge status="warning" label={t('fuelPage.flaggedBadge')} /> : <span className="text-slate-400">—</span>),
    },
    {
      key: 'receipt_photo',
      header: 'fuelPage.col.receipt',
      render: (r) =>
        r.receipt_photo ? (
          <a href={r.receipt_photo} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline dark:text-blue-400">
            {t('fuelPage.receipt')}
          </a>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('menu.fuelLogs')}
        subtitle={t('fuelPage.subtitle')}
        actions={
          <button type="button" className="btn-primary" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> {t('fuelPage.add')}
          </button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard loading={recent.loading} title={t('fuelPage.stat.fills')} value={thisMonth.length} icon={Fuel} color="blue" />
        <StatCard loading={recent.loading} title={t('fuelPage.stat.liters')} value={`${num(liters, 1)} L`} icon={Droplets} color="green" />
        <StatCard loading={recent.loading} title={t('fuelPage.stat.cost')} value={money(cost)} icon={Wallet} color="amber" />
        <StatCard
          loading={recent.loading}
          title={t('fuelPage.stat.efficiency')}
          value={efficiency === null ? '—' : `${num(efficiency, 1)} km/L`}
          icon={Gauge}
          color="blue"
        />
      </div>

      {voucherList.length > 0 && (
        <div className="card mb-6 p-4">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <Ticket className="h-5 w-5 text-primary dark:text-blue-400" /> {t('fuelPage.vouchersTitle')}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {voucherList.map((v) => (
              <div key={v.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
                <div>
                  <p className="font-mono text-base font-bold">{v.code}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {v.plate_number} · {num(v.liters, 0)} L · {t('fuelPage.expires', { date: formatDate(v.expiry_date) })}
                  </p>
                </div>
                <button type="button" className="btn-secondary !px-2.5 !py-1.5" onClick={() => copy(v.code)} title={t('users.copy')}>
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <FilterBar
        params={paged.params}
        onChange={paged.setFilter}
        onReset={paged.resetFilters}
        searchPlaceholder="fuelPage.search"
        filters={[
          { key: 'flagged', label: 'fuelPage.col.flag', options: [{ value: '1', label: 'fuelPage.flaggedOnly' }] },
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
      />

      <Modal open={open} onClose={() => setOpen(false)} title={t('fuelPage.add')} size="lg">
        {open && (
          <DynamicForm
            fields={fields}
            initial={{ vehicle_id: assigned ? String(assigned) : '' }}
            options={options}
            onCancel={() => setOpen(false)}
            onSubmit={async (payload) => {
              const { data } = await api.post('/fuel', payload);
              toast.success(t('common.saved'));
              if (data.flagged) toast.info(t('fuelPage.flaggedInfo'));
              setOpen(false);
              paged.reload();
              recent.reload(true);
              vouchers.reload(true);
            }}
          />
        )}
      </Modal>
    </>
  );
}