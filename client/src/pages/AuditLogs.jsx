import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatDateTime } from '../utils/helpers.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import DataTable from '../components/ui/DataTable.jsx';
import Modal from '../components/ui/Modal.jsx';

const ACTIONS = [
  'CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'REJECT', 'LOGIN', 'LOGIN_FAILED',
  'CHANGE_PASSWORD', 'RESET_PASSWORD', 'ACTIVATE', 'DEACTIVATE', 'UPDATE_PROFILE',
];

const actionColor = (a) => {
  if (a === 'DELETE' || a === 'REJECT' || a === 'LOGIN_FAILED' || a === 'DEACTIVATE')
    return 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300';
  if (a === 'CREATE' || a === 'APPROVE' || a === 'ACTIVATE')
    return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300';
  if (a === 'LOGIN') return 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300';
  return 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300';
};

export default function AuditLogs() {
  const { t } = useTranslation();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ action: '', from: '', to: '' });
  const [details, setDetails] = useState(null);

  const load = async (f = filters) => {
    setLoading(true);
    try {
      const params = {};
      Object.entries(f).forEach(([k, v]) => v && (params[k] = v));
      const { data } = await api.get('/audit-logs', { params });
      setRows(data.data);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    const empty = { action: '', from: '', to: '' };
    setFilters(empty);
    load(empty);
  };

  const columns = [
    { key: 'created_at', header: t('audit.when'), sortable: true, render: (r) => formatDateTime(r.created_at), searchValue: (r) => formatDateTime(r.created_at) },
    { key: 'user_name', header: t('audit.user'), sortable: true },
    {
      key: 'action',
      header: t('audit.action'),
      sortable: true,
      render: (r) => (
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${actionColor(r.action)}`}>
          {t(`audit.actions.${r.action}`, { defaultValue: r.action })}
        </span>
      ),
      searchValue: (r) => t(`audit.actions.${r.action}`, { defaultValue: r.action }),
    },
    {
      key: 'entity',
      header: t('audit.entity'),
      sortable: true,
      render: (r) => `${r.entity}${r.entity_id ? ` #${r.entity_id}` : ''}`,
      searchValue: (r) => `${r.entity} ${r.entity_id || ''}`,
    },
    { key: 'ip_address', header: t('audit.ip'), sortable: true },
    {
      key: 'details',
      header: t('audit.details'),
      searchValue: () => '',
      render: (r) =>
        r.old_values || r.new_values ? (
          <button className="rounded p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700" onClick={() => setDetails(r)} title={t('common.view')}>
            <Eye className="h-4 w-4" />
          </button>
        ) : (
          '—'
        ),
    },
  ];

  const toolbar = (
    <>
      <select className="input !w-auto" value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value })}>
        <option value="">{t('audit.action')}: {t('common.all')}</option>
        {ACTIONS.map((a) => (
          <option key={a} value={a}>
            {t(`audit.actions.${a}`)}
          </option>
        ))}
      </select>
      <input type="date" className="input !w-auto" title={t('common.from')} value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
      <input type="date" className="input !w-auto" title={t('common.to')} value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
      <button className="btn-primary !py-2" onClick={() => load()}>
        {t('common.filter')}
      </button>
      <button className="btn-secondary !py-2" onClick={reset}>
        {t('common.reset')}
      </button>
    </>
  );

  return (
    <>
      <PageHeader title={t('audit.title')} subtitle={t('audit.subtitle')} />
      <DataTable columns={columns} data={rows} loading={loading} toolbar={toolbar} pageSizes={[10, 25, 50, 100]} />

      <Modal open={!!details} onClose={() => setDetails(null)} title={t('audit.details')} size="lg">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <p className="mb-1 text-sm font-semibold">{t('audit.oldValues')}</p>
            <pre className="max-h-80 overflow-auto rounded-lg bg-slate-100 p-3 text-xs dark:bg-slate-900">
              {details?.old_values ? JSON.stringify(details.old_values, null, 2) : '—'}
            </pre>
          </div>
          <div>
            <p className="mb-1 text-sm font-semibold">{t('audit.newValues')}</p>
            <pre className="max-h-80 overflow-auto rounded-lg bg-slate-100 p-3 text-xs dark:bg-slate-900">
              {details?.new_values ? JSON.stringify(details.new_values, null, 2) : '—'}
            </pre>
          </div>
        </div>
      </Modal>
    </>
  );
}