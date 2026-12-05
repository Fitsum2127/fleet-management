import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api, { getErrorMessage } from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from './Modal.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import DynamicForm from './DynamicForm.jsx';

const SOLID = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  danger: 'btn-danger',
  success: 'btn bg-emerald-600 text-white hover:bg-emerald-700',
};
const ICON = {
  primary: 'text-blue-700 dark:text-blue-400',
  secondary: 'text-slate-600 dark:text-slate-300',
  danger: 'text-red-600',
  success: 'text-emerald-600',
};

/*
 action: {
   label, icon, variant, iconOnly,
   request: (row, values) => ({ method, url, data }),   // API call
   onClick: async (row) => {},                            // or a custom handler (downloads, navigation)
   confirm: { title, message, params } | (row) => {...},  // asks first
   form: { title, fields, initial, size, columns, submitLabel } | (row) => {...},  // asks for input first
   success: 'i18n.key' | false
 }
*/
export default function ActionButton({ action, row = null, onDone, options = {} }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const Icon = action.icon;
  const variant = action.variant || 'secondary';
  const label = t(action.label, { defaultValue: action.label });
  const confirm = typeof action.confirm === 'function' ? action.confirm(row) : action.confirm;
  const form = typeof action.form === 'function' ? action.form(row) : action.form;

  const run = async (values) => {
    const req = action.request(row, values);
    const { data } = await api.request({ method: req.method || 'post', url: req.url, data: req.data });
    if (action.success !== false) toast.success(t(action.success || 'common.saved', { defaultValue: 'Saved' }));
    if (action.after) action.after(data, row);
    if (onDone) onDone(data, row);
    return data;
  };

  const click = async () => {
    if (form || confirm) {
      setOpen(true);
      return;
    }
    setBusy(true);
    try {
      if (action.onClick) await action.onClick(row);
      else await run();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const className = action.iconOnly
    ? `rounded p-1.5 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-700 ${ICON[variant]}`
    : SOLID[variant];

  return (
    <>
      <button type="button" title={label} onClick={click} disabled={busy} className={className}>
        {Icon && <Icon className="h-4 w-4" />}
        {!action.iconOnly && label}
      </button>

      {form && (
        <Modal open={open} onClose={() => setOpen(false)} title={t(form.title || action.label, { defaultValue: form.title || action.label })} size={form.size || 'md'}>
          {open && (
            <DynamicForm
              fields={form.fields}
              initial={typeof form.initial === 'function' ? form.initial(row) : form.initial || {}}
              options={options}
              columns={form.columns || 1}
              submitLabel={form.submitLabel}
              onCancel={() => setOpen(false)}
              onSubmit={async (payload) => {
                await run(payload);
                setOpen(false);
              }}
            />
          )}
        </Modal>
      )}

      {confirm && !form && (
        <ConfirmDialog
          open={open}
          danger={variant === 'danger' || !!confirm.danger}
          loading={busy}
          title={t(confirm.title || action.label, { defaultValue: confirm.title || action.label })}
          message={t(confirm.message || '', { defaultValue: confirm.message || '', ...(confirm.params || {}) })}
          confirmText={t(confirm.confirmText || action.label, { defaultValue: confirm.confirmText || action.label })}
          onCancel={() => setOpen(false)}
          onConfirm={async () => {
            setBusy(true);
            try {
              if (action.onClick) await action.onClick(row);
              else await run();
              setOpen(false);
            } catch (err) {
              toast.error(getErrorMessage(err, t));
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </>
  );
}