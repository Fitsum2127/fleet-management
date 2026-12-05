import { useTranslation } from 'react-i18next';
import Skeleton from './Skeleton.jsx';
import EmptyState from './EmptyState.jsx';
import Pagination from './Pagination.jsx';
import { renderCell } from './cells.jsx';

export default function ServerTable({ columns, data, loading, meta, onPage, onLimit, ctx, rowKey = 'id', empty, onRowClick }) {
  const { t } = useTranslation();

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={`whitespace-nowrap px-4 py-3 font-semibold ${c.align === 'right' ? 'text-right' : ''}`}>
                  {c.header ? t(c.header, { defaultValue: c.header }) : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
            {loading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {columns.map((c) => (
                      <td key={c.key} className="px-4 py-3">
                        <Skeleton className="h-4 w-full" />
                      </td>
                    ))}
                  </tr>
                ))
              : data.map((row, i) => (
                  <tr
                    key={row[rowKey] ?? i}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`hover:bg-slate-50 dark:hover:bg-slate-700/40 ${onRowClick ? 'cursor-pointer' : ''}`}
                  >
                    {columns.map((c) => (
                      <td key={c.key} className={`px-4 py-3 align-middle ${c.align === 'right' ? 'text-right' : ''} ${c.nowrap ? 'whitespace-nowrap' : ''}`}>
                        {c.render ? c.render(row, ctx) : renderCell(c, row, ctx)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
        {!loading && data.length === 0 && <EmptyState title={empty || t('common.noData')} text={t('common.noDataHint')} />}
      </div>
      {meta && <Pagination meta={meta} onPage={onPage} onLimit={onLimit} />}
    </div>
  );
}