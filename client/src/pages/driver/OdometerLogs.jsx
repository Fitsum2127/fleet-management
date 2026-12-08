import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gauge, ListChecks, Route } from 'lucide-react';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDateTime, num, parseDate } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import DataTable from '../../components/ui/DataTable.jsx';

const SOURCES = ['trip_start', 'trip_end', 'fuel', 'pre_trip', 'post_trip'];
const pad = (n) => String(n).padStart(2, '0');
const monthOf = (v) => {
  const d = parseDate(v);
  return d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}` : '';
};

export default function OdometerLogs() {
  const { t } = useTranslation();
  const trips = useFetch('/trips/my', { params: { limit: 100 } });
  const fuel = useFetch('/fuel', { params: { limit: 100 } });
  const insp = useFetch('/inspections', { params: { limit: 100 } });
  const [source, setSource] = useState('');
  const loading = trips.loading || fuel.loading || insp.loading;

  const rows = useMemo(() => {
    const out = [];
    (trips.data?.data || []).forEach((tr) => {
      const ref = `${tr.request_no} · ${tr.destination}`;
      if (tr.start_odometer !== null && tr.start_odometer !== undefined && tr.start_time) {
        out.push({ id: `ts-${tr.id}`, source: 'trip_start', at: tr.start_time, odometer: Number(tr.start_odometer), plate: tr.plate_number, ref });
      }
      if (tr.end_odometer !== null && tr.end_odometer !== undefined && tr.end_time) {
        out.push({ id: `te-${tr.id}`, source: 'trip_end', at: tr.end_time, odometer: Number(tr.end_odometer), plate: tr.plate_number, ref });
      }
    });
    (fuel.data?.data || []).forEach((f) => {
      out.push({ id: `f-${f.id}`, source: 'fuel', at: f.fuel_date, odometer: Number(f.odometer), plate: f.plate_number, ref: f.station || '' });
    });
    (insp.data?.data || []).forEach((i) => {
      if (i.odometer !== null && i.odometer !== undefined) {
        out.push({ id: `i-${i.id}`, source: i.inspection_type, at: i.created_at, odometer: Number(i.odometer), plate: i.plate_number, ref: '' });
      }
    });
    return out.sort((a, b) => new Date(b.at) - new Date(a.at));
  }, [trips.data, fuel.data, insp.data]);

  const visible = source ? rows.filter((r) => r.source === source) : rows;
  const month = monthOf(new Date());
  const kmMonth = (trips.data?.data || [])
    .filter((tr) => tr.status === 'completed' && tr.distance !== null && monthOf(tr.end_time) === month)
    .reduce((s, tr) => s + Number(tr.distance), 0);

  const columns = [
    {
      key: 'at',
      header: t('odo.col.date'),
      sortable: true,
      render: (r) => formatDateTime(r.at),
      sortValue: (r) => new Date(r.at).getTime(),
      searchValue: () => '',
    },
    { key: 'plate', header: t('odo.col.vehicle'), sortable: true },
    {
      key: 'source',
      header: t('odo.col.source'),
      sortable: true,
      render: (r) => t(`odo.src.${r.source}`),
      sortValue: (r) => t(`odo.src.${r.source}`),
      searchValue: (r) => t(`odo.src.${r.source}`),
    },
    {
      key: 'odometer',
      header: t('odo.col.reading'),
      sortable: true,
      render: (r) => <span className="font-semibold">{num(r.odometer, 0)} km</span>,
      searchValue: (r) => String(r.odometer),
    },
    { key: 'ref', header: t('odo.col.ref') },
  ];

  const toolbar = (
    <select className="input !w-auto" value={source} onChange={(e) => setSource(e.target.value)}>
      <option value="">{t('odo.allSources')}</option>
      {SOURCES.map((s) => (
        <option key={s} value={s}>
          {t(`odo.src.${s}`)}
        </option>
      ))}
    </select>
  );

  return (
    <>
      <PageHeader title={t('menu.odometerLogs')} subtitle={t('odo.subtitle')} />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard loading={loading} title={t('odo.stat.latest')} value={rows[0] ? `${num(rows[0].odometer, 0)} km` : '—'} icon={Gauge} color="blue" />
        <StatCard loading={loading} title={t('odo.stat.readings')} value={rows.length} icon={ListChecks} color="green" />
        <StatCard loading={loading} title={t('odo.stat.month')} value={`${num(kmMonth, 0)} km`} icon={Route} color="amber" />
      </div>

      <DataTable columns={columns} data={visible} loading={loading} toolbar={toolbar} />
      <p className="mt-3 text-xs text-slate-400">{t('odo.hint')}</p>
    </>
  );
}