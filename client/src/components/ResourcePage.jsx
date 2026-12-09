import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Pencil, Trash2, Eye } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { usePaged } from '../../hooks/usePaged.js';
import { useLookups } from '../../hooks/useLookups.js';
import { can } from '../../utils/options.js';
import PageHeader from './PageHeader.jsx';
import FilterBar from './FilterBar.jsx';
import ServerTable from './ServerTable.jsx';
import StatsRow from './StatsRow.jsx';
import ActionButton from './ActionButton.jsx';
import Modal from './Modal.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import DynamicForm from './DynamicForm.jsx';

/*
 A complete list page: filters, paged table, create/edit modal, delete and per-row actions.
 Props:
   title, subtitle, endpoint, columns, filters, noSearch, searchPlaceholder
   top: any node, shown between the stat cards and the filters
   form: { fields, title, editTitle, size, columns, defaults, mapRow(row), mapPayload(payload,row), createUrl, updateUrl(row), updateMethod }
   canCreate / canEdit / canDelete: true | ['role', ...] | (user, row) => bool
   editable(row) / deletable(row): extra per-row checks
   rowActions, headerActions: ActionButton configs ({ to } makes a link button on headerActions)
   stats: { endpoint, items }, lookups: ['vehicles', ...], detailPath(row), createPath
   defaultParams, pageSize, deleteLabel(row), afterSave(data,row)
*/
export default function ResourcePage({
  title, subtitle, endpoint, columns, filters = [], noSearch = false, searchPlaceholder, top,
  form, canCreate, canEdit, canDelete, editable, deletable, rowActions = [], headerActions = [],
  stats, lookups = [], detailPath, createPath, defaultParams = {}, pageSize = 10, rowKey = 'id',
  emptyText, deleteLabel, afterSave, extraFilters,
}) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const toast = useToast();
  const paged = usePaged(endpoint, { initialParams: defaultParams, pageSize });
  const { options } = useLookups(lookups);
  const [modal, setModal] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);
  const [statsKey, setStatsKey] = useState(0);

  const refresh = () => {
    paged.reload();
    setStatsKey((k) => k + 1);
  };
  const ctx = { t, lang: i18n.language, user, reload: refresh, options };

  const showCreate = can(canCreate, user) && (form || createPath);

  const save = async (payload) => {
    const row = modal.row;
    const url = row ? (form.updateUrl ? form.updateUrl(row) : `${endpoint}/${row[rowKey]}`) : form.createUrl || endpoint;
    const body = form.mapPayload && !(payload instanceof FormData) ? form.mapPayload(payload, row) : payload;
    const { data } = await api.request({ method: row ? form.updateMethod || 'put' : 'post', url, data: body });
    toast.success(t(row ? 'common.updated' : 'common.created'));
    setModal(null);
    refresh();
    if (afterSave) afterSave(data, row);
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`${endpoint}/${toDelete[rowKey]}`);
      toast.success(t('common.deleted'));
      setToDelete(null);
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const actionColumn = {
    key: 'actions',
    header: 'common.actions',
    render: (row) => (
      <div className="flex items-center gap-1">
        {detailPath && (
          <Link to={detailPath(row)} title={t('common.view')} className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">
            <Eye className="h-4 w-4" />
          </Link>
        )}
        {rowActions
          .filter((a) => !a.show || a.show(row, user))
          .map((a) => (
            <ActionButton key={a.key || a.label} action={{ ...a, iconOnly: a.iconOnly ?? true }} row={row} onDone={refresh} options={options} />
          ))}
        {form && can(canEdit, user, row) && (!editable || editable(row)) && (
          <button type="button" title={t('common.edit')} onClick={() => setModal({ row })} className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">
            <Pencil className="h-4 w-4" />
          </button>
        )}
        {can(canDelete, user, row) && (!deletable || deletable(row)) && (
          <button type="button" title={t('common.delete')} onClick={() => setToDelete(row)} className="rounded p-1.5 text-red-600 hover:bg-slate-100 dark:hover:bg-slate-700">
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    ),
  };

  const hasRowTools = detailPath || rowActions.length || form || canDelete;
  const allColumns = hasRowTools ? [...columns, actionColumn] : columns;

  const headerButtons = (
    <>
      {headerActions
        .filter((a) => !a.show || a.show(user))
        .map((a) =>
          a.to ? (
            <Link key={a.key || a.label} to={a.to} className={a.variant === 'primary' ? 'btn-primary' : 'btn-secondary'}>
              {a.icon && <a.icon className="h-4 w-4" />} {t(a.label, { defaultValue: a.label })}
            </Link>
          ) : (
            <ActionButton key={a.key || a.label} action={a} onDone={refresh} options={options} />
          )
        )}
      {showCreate &&
        (createPath ? (
          <Link to={createPath} className="btn-primary">
            <Plus className="h-4 w-4" /> {t(form?.createLabel || 'common.create')}
          </Link>
        ) : (
          <button type="button" className="btn-primary" onClick={() => setModal({ row: null })}>
            <Plus className="h-4 w-4" /> {t(form?.createLabel || 'common.create')}
          </button>
        ))}
    </>
  );

  return (
    <>
      <PageHeader title={t(title)} subtitle={subtitle ? t(subtitle) : undefined} actions={headerButtons} />
      {stats && <StatsRow endpoint={stats.endpoint} items={stats.items} refreshKey={statsKey} />}
      {top}

      <FilterBar
        filters={filters}
        params={paged.params}
        onChange={paged.setFilter}
        onReset={paged.resetFilters}
        options={options}
        search={!noSearch}
        searchPlaceholder={searchPlaceholder}
        extra={extraFilters}
      />

      <ServerTable
        columns={allColumns}
        data={paged.data}
        loading={paged.loading}
        meta={paged.meta}
        onPage={paged.setPage}
        onLimit={paged.setLimit}
        ctx={ctx}
        rowKey={rowKey}
        empty={emptyText ? t(emptyText) : undefined}
      />

      {form && (
        <Modal
          open={!!modal}
          onClose={() => setModal(null)}
          title={t(modal?.row ? form.editTitle || 'common.edit' : form.title || 'common.create')}
          size={form.size || 'lg'}
        >
          {modal && (
            <DynamicForm
              key={modal.row ? modal.row[rowKey] : 'new'}
              fields={form.fields}
              columns={form.columns || 2}
              initial={modal.row ? (form.mapRow ? form.mapRow(modal.row) : modal.row) : form.defaults || {}}
              existing={modal.row}
              options={options}
              onCancel={() => setModal(null)}
              onSubmit={save}
            />
          )}
        </Modal>
      )}

      <ConfirmDialog
        open={!!toDelete}
        danger
        loading={busy}
        title={t('common.deleteTitle')}
        message={t('common.deleteMsg', { name: toDelete && deleteLabel ? deleteLabel(toDelete) : '' })}
        confirmText={t('common.delete')}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}