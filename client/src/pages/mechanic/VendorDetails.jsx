import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDate, money } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import DetailGrid from '../../components/ui/DetailGrid.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

export default function VendorDetails() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { data, loading, error, reload } = useFetch(`/vendors/${id}`);

  if (error && !data) return <ErrorCard onRetry={() => reload()} />;
  if (loading || !data) return <Skeleton className="h-96 w-full" />;

  const { vendor: v, jobs, quotes } = data;

  const info = [
    { label: 'vendor.f.contact', value: v.contact_person },
    { label: 'common.phone', value: v.phone },
    { label: 'common.email', value: v.email },
    { label: 'vendor.f.specialization', value: v.specialization },
    { label: 'vendor.f.address', value: v.address, span: 2 },
  ];

  return (
    <>
      <PageHeader
        title={v.name}
        subtitle={v.specialization}
        actions={
          <Link to="/vendors" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" /> {t('common.back')}
          </Link>
        }
      />

      <div className="card mb-6 p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold">{t('vendor.d.info')}</h2>
          <StatusBadge status={v.is_active ? 'active' : 'inactive'} />
        </div>
        <DetailGrid items={info} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 p-4 font-semibold dark:border-slate-700">{t('vendor.d.jobs')}</div>
          {jobs.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-400">{t('vendor.d.noJobs')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">{t('maint.col.order')}</th>
                    <th className="px-4 py-3">{t('maint.col.vehicle')}</th>
                    <th className="px-4 py-3">{t('common.status')}</th>
                    <th className="px-4 py-3 text-right">{t('maint.cost.external')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {jobs.map((j) => (
                    <tr key={j.id}>
                      <td className="px-4 py-3">
                        <Link to={`/maintenance/${j.id}`} className="font-medium text-blue-700 hover:underline dark:text-blue-400">
                          {j.wo_no}
                        </Link>
                        <p className="text-xs text-slate-400">{j.title}</p>
                      </td>
                      <td className="px-4 py-3">{j.plate_number}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={j.status} />
                      </td>
                      <td className="px-4 py-3 text-right">{money(j.external_cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 p-4 font-semibold dark:border-slate-700">{t('vendor.d.quotes')}</div>
          {quotes.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-400">{t('vendor.d.noQuotes')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">{t('maint.col.order')}</th>
                    <th className="px-4 py-3 text-right">{t('maint.f.amount')}</th>
                    <th className="px-4 py-3">{t('maint.warranty')}</th>
                    <th className="px-4 py-3">{t('common.status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {quotes.map((q) => (
                    <tr key={q.id}>
                      <td className="px-4 py-3">
                        <Link to={`/maintenance/${q.work_order_id}`} className="font-medium text-blue-700 hover:underline dark:text-blue-400">
                          {q.wo_no}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-right">{money(q.amount)}</td>
                      <td className="whitespace-nowrap px-4 py-3">{q.warranty_end ? formatDate(q.warranty_end) : '—'}</td>
                      <td className="px-4 py-3">{q.is_approved ? <StatusBadge status="approved" /> : <span className="text-slate-400">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}