import { useTranslation } from 'react-i18next';
import { Plus, Pencil, Trash2, Info } from 'lucide-react';
import { useFetch } from '../../hooks/useFetch.js';
import { money } from '../../utils/format.js';
import ActionButton from '../../components/ui/ActionButton.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const addAction = {
  key: 'add',
  label: 'pdiem.rates.add',
  icon: Plus,
  variant: 'primary',
  success: 'common.saved',
  form: {
    title: 'pdiem.rates.add', size: 'sm', columns: 1, submitLabel: 'common.save',
    fields: [
      { name: 'destination', label: 'pdiem.f.destination', required: true, maxLength: 150 },
      { name: 'rate', label: 'pdiem.rates.perDay', type: 'number', min: 0, required: true },
    ],
  },
  request: (row, v) => ({ method: 'post', url: '/per-diem/rates', data: v }),
};

const editAction = {
  key: 'edit',
  label: 'common.edit',
  icon: Pencil,
  variant: 'secondary',
  iconOnly: true,
  success: 'common.saved',
  form: {
    title: 'pdiem.rates.edit', size: 'sm', columns: 1, submitLabel: 'common.save',
    initial: (r) => ({ destination: r.destination, rate: r.rate }),
    fields: [
      { name: 'destination', label: 'pdiem.f.destination', required: true, disabled: true },
      { name: 'rate', label: 'pdiem.rates.perDay', type: 'number', min: 0, required: true },
    ],
  },
  request: (row, v) => ({ method: 'post', url: '/per-diem/rates', data: v }),
};

const deleteAction = {
  key: 'delete',
  label: 'common.delete',
  icon: Trash2,
  variant: 'danger',
  iconOnly: true,
  success: 'common.deleted',
  confirm: { title: 'common.deleteTitle', message: 'pdiem.rates.deleteMsg' },
  request: (row) => ({ method: 'delete', url: `/per-diem/rates/${row.id}` }),
};

export default function PerDiemRates({ canEdit }) {
  const { t } = useTranslation();
  const { data, loading, error, reload } = useFetch('/per-diem/rates');

  if (error && !data) return <ErrorCard onRetry={() => reload()} />;
  const rates = data?.data || [];

  return (
    <div className="space-y-4">
      <div className="flex gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
        <Info className="mt-0.5 h-5 w-5 shrink-0" />
        <p>{t('pdiem.rates.hint', { rate: money(data?.default_rate || 0) })}</p>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-700">
          <h2 className="font-semibold">{t('pdiem.rates.title')}</h2>
          {canEdit && <ActionButton onDone={() => reload(true)} action={addAction} />}
        </div>
        {loading ? (
          <Skeleton className="m-4 h-24" />
        ) : rates.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">{t('pdiem.rates.empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">{t('pdiem.f.destination')}</th>
                  <th className="px-4 py-3 text-right">{t('pdiem.rates.perDay')}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {rates.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium">{r.destination}</td>
                    <td className="px-4 py-3 text-right">{money(r.rate)}</td>
                    <td className="px-4 py-3 text-right">
                      {canEdit && (
                        <div className="flex justify-end gap-1">
                          <ActionButton row={r} onDone={() => reload(true)} action={editAction} />
                          <ActionButton row={r} onDone={() => reload(true)} action={deleteAction} />
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}