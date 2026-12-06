import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, FileSpreadsheet, Play, Loader2 } from 'lucide-react';
import api, { downloadFile, getErrorMessage } from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { money, num, todayInput } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const MAX_ROWS = 200;

function show(value, col) {
  if (value === null || value === undefined || value === '') return '—';
  if (col.type === 'money') return money(value);
  if (col.type === 'number') return num(value);
  return String(value);
}

export default function Reports() {
  const { t } = useTranslation();
  const toast = useToast();
  const catalog = useFetch('/reports');
  const list = useMemo(() => catalog.data?.data || [], [catalog.data]);
  const today = todayInput();
  const [type, setType] = useState('');
  const [range, setRange] = useState({ from: `${today.slice(0, 7)}-01`, to: today });
  const [report, setReport] = useState(null);
  const [running, setRunning] = useState(false);
  const [exporting, setExporting] = useState('');
  const def = list.find((r) => r.key === type);

  const run = async (key = type, r = range) => {
    if (!key) return;
    setRunning(true);
    try {
      const { data } = await api.get(`/reports/${key}`, { params: r });
      setReport(data);
    } catch (err) {
      setReport(null);
      toast.error(getErrorMessage(err, t));
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    if (!type && list.length) setType(list[0].key);
  }, [list, type]);

  useEffect(() => {
    if (type) run(type, range);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  const exportAs = async (format) => {
    setExporting(format);
    try {
      await downloadFile(`/reports/${type}`, { ...range, format }, `${type}-report.${format}`);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setExporting('');
    }
  };

  if (catalog.error && !catalog.data) return <ErrorCard onRetry={() => catalog.reload()} />;

  const totals = {};
  if (report) {
    report.columns.filter((c) => c.sum).forEach((c) => {
      totals[c.key] = report.rows.reduce((s, r) => s + Number(r[c.key] || 0), 0);
    });
  }

  return (
    <>
      <PageHeader title={t('menu.reports')} subtitle={t('reports.subtitle')} />

      {catalog.loading ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-4">
          <div className="card h-fit p-2 lg:col-span-1">
            {list.map((r) => (
              <button
                type="button"
                key={r.key}
                onClick={() => setType(r.key)}
                className={`flex w-full items-center rounded-lg px-3 py-2.5 text-left text-sm transition ${
                  type === r.key ? 'bg-primary font-semibold text-white dark:bg-blue-500' : 'hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {t(`reports.${r.key}`, { defaultValue: r.title })}
              </button>
            ))}
          </div>

          <div className="space-y-4 lg:col-span-3">
            <div className="card flex flex-wrap items-end gap-3 p-4">
              {def?.date_filter && (
                <>
                  <label className="text-sm">
                    <span className="label">{t('reports.from')}</span>
                    <input type="date" className="input" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
                  </label>
                  <label className="text-sm">
                    <span className="label">{t('reports.to')}</span>
                    <input type="date" className="input" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
                  </label>
                </>
              )}
              <button type="button" className="btn-primary" onClick={() => run()} disabled={running}>
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} {t('reports.generate')}
              </button>
              <div className="ml-auto flex gap-2">
                <button type="button" className="btn-secondary" onClick={() => exportAs('pdf')} disabled={!!exporting || !report}>
                  {exporting === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} PDF
                </button>
                <button type="button" className="btn-secondary" onClick={() => exportAs('xlsx')} disabled={!!exporting || !report}>
                  {exporting === 'xlsx' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />} Excel
                </button>
              </div>
            </div>

            {running && !report && <Skeleton className="h-64 w-full" />}

            {report && (
              <>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {report.summary.map((s) => (
                    <div key={s.label} className="card p-4">
                      <p className="text-xs text-slate-500 dark:text-slate-400">{s.label}</p>
                      <p className="mt-1 text-xl font-bold">{show(s.value, s)}</p>
                    </div>
                  ))}
                </div>

                <div className="card overflow-hidden">
                  <div className="border-b border-slate-200 px-4 py-3 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    {report.subtitle}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                        <tr>
                          {report.columns.map((c) => (
                            <th key={c.key} className={`whitespace-nowrap px-4 py-3 font-semibold ${c.type ? 'text-right' : 'text-left'}`}>
                              {c.header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                        {report.rows.slice(0, MAX_ROWS).map((r, i) => (
                          <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                            {report.columns.map((c) => (
                              <td key={c.key} className={`whitespace-nowrap px-4 py-2.5 ${c.type ? 'text-right' : ''}`}>
                                {show(r[c.key], c)}
                              </td>
                            ))}
                          </tr>
                        ))}
                        {Object.keys(totals).length > 0 && (
                          <tr className="bg-slate-50 font-semibold dark:bg-slate-900/50">
                            {report.columns.map((c, i) => (
                              <td key={c.key} className={`whitespace-nowrap px-4 py-2.5 ${c.type ? 'text-right' : ''}`}>
                                {i === 0 ? t('reports.total') : totals[c.key] !== undefined ? show(totals[c.key], c) : ''}
                              </td>
                            ))}
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  {report.rows.length === 0 && <EmptyState title={t('common.noData')} text={t('reports.emptyHint')} />}
                  {report.rows.length > MAX_ROWS && (
                    <p className="border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-700">
                      {t('reports.limited', { max: MAX_ROWS, total: report.rows.length })}
                    </p>
                  )}
                </div>
                <p className="text-xs text-slate-400">{t('reports.englishNote')}</p>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}