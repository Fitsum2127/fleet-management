import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Info, CheckCircle2, AlertTriangle, XCircle, CheckCheck, Bell } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDateTime } from '../../utils/format.js';
import { alertText } from '../../utils/alerts.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const ICONS = { info: Info, success: CheckCircle2, warning: AlertTriangle, danger: XCircle };
const COLORS = { info: 'text-blue-500', success: 'text-emerald-500', warning: 'text-amber-500', danger: 'text-red-500' };

export default function Notifications() {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useFetch('/notifications');
  const items = data?.data || [];

  const open = async (n) => {
    try {
      if (!n.is_read) await api.patch(`/notifications/${n.id}/read`);
    } catch {
      /* ignore */
    }
    if (n.link) navigate(n.link);
    else reload(true);
  };

  const markAll = async () => {
    try {
      await api.patch('/notifications/read-all');
      reload(true);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    }
  };

  if (error && !data) return <ErrorCard onRetry={() => reload()} />;

  return (
    <>
      <PageHeader
        title={t('menu.notifications')}
        subtitle={t('notifPage.subtitle', { count: data?.unread ?? 0 })}
        actions={
          (data?.unread || 0) > 0 && (
            <button type="button" className="btn-secondary" onClick={markAll}>
              <CheckCheck className="h-4 w-4" /> {t('notifications.markAll')}
            </button>
          )
        }
      />

      <div className="card overflow-hidden">
        {loading && (
          <div className="space-y-3 p-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        )}
        {!loading && items.length === 0 && <EmptyState icon={Bell} title={t('notifications.empty')} />}
        <ul className="divide-y divide-slate-100 dark:divide-slate-700">
          {items.map((n) => {
            const Icon = ICONS[n.type] || Info;
            const text = alertText(n, t);
            return (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => open(n)}
                  className={`flex w-full gap-4 px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-700/40 ${n.is_read ? 'opacity-60' : ''}`}
                >
                  <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${COLORS[n.type] || COLORS.info}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{text.title}</span>
                    {text.message && <span className="block text-sm text-slate-500 dark:text-slate-400">{text.message}</span>}
                    <span className="mt-1 block text-xs text-slate-400">{formatDateTime(n.created_at)}</span>
                  </span>
                  {!n.is_read && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-blue-500" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="mt-3 text-xs text-slate-400">{t('notifPage.latest')}</p>
    </>
  );
}