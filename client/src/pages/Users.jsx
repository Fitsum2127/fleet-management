import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Pencil, UserX, UserCheck, KeyRound, Copy } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDateTime, localName } from '../utils/helpers.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import DataTable from '../components/ui/DataTable.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Modal from '../components/ui/Modal.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import FormField from '../components/ui/FormField.jsx';

function UserFormModal({ open, onClose, user, roles, departments, onSaved }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const isEdit = !!user;
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({
        full_name: user?.full_name || '',
        email: user?.email || '',
        phone: user?.phone || '',
        role_id: user?.role_id || '',
        department_id: user?.department_id || '',
        password: '',
      });
      setErrors({});
    }
  }, [open, user]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const validate = () => {
    const errs = {};
    if (!form.full_name.trim()) errs.full_name = t('validation.required');
    if (!form.email.trim()) errs.email = t('validation.required');
    else if (!/^\S+@\S+\.\S+$/.test(form.email)) errs.email = t('validation.email');
    if (!form.role_id) errs.role_id = t('validation.required');
    if (!isEdit && form.password && form.password.length < 8) errs.password = t('validation.passwordMin');
    return errs;
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      const payload = {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone || null,
        role_id: Number(form.role_id),
        department_id: form.department_id ? Number(form.department_id) : null,
      };
      if (isEdit) {
        await api.put(`/users/${user.id}`, payload);
        toast.success(t('users.updated'));
        onSaved(null);
      } else {
        if (form.password) payload.password = form.password;
        const { data } = await api.post('/users', payload);
        toast.success(t('users.created'));
        onSaved(data.tempPassword ? { name: payload.full_name, password: data.tempPassword } : null);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? t('users.edit') : t('users.add')}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <FormField label={t('common.name')} error={errors.full_name} required>
          <input className="input" value={form.full_name || ''} onChange={set('full_name')} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t('common.email')} error={errors.email} required>
            <input type="email" className="input" value={form.email || ''} onChange={set('email')} />
          </FormField>
          <FormField label={t('common.phone')}>
            <input className="input" value={form.phone || ''} onChange={set('phone')} />
          </FormField>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t('common.role')} error={errors.role_id} required>
            <select className="input" value={form.role_id || ''} onChange={set('role_id')}>
              <option value="">{t('common.select')}</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {t(`roles.${r.code}`)}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label={t('common.department')}>
            <select className="input" value={form.department_id || ''} onChange={set('department_id')}>
              <option value="">{t('common.select')}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {localName(d, 'name', i18n.language)}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        {!isEdit && (
          <FormField label={t('users.initialPassword')} error={errors.password} hint={t('users.passwordHint')}>
            <input type="text" className="input" value={form.password || ''} onChange={set('password')} autoComplete="off" />
          </FormField>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Users() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterRole, setFilterRole] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [modal, setModal] = useState({ open: false, user: null });
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tempPassword, setTempPassword] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/users');
      setUsers(data.data);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    api.get('/lookups/roles').then((r) => setRoles(r.data.data));
    api.get('/lookups/departments').then((r) => setDepartments(r.data.data));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visible = users.filter(
    (u) =>
      (!filterRole || u.role === filterRole) &&
      (!filterStatus || (filterStatus === 'active' ? u.is_active : !u.is_active))
  );

  const runConfirm = async () => {
    setBusy(true);
    try {
      const u = confirm.user;
      if (confirm.type === 'toggle') {
        await api.patch(`/users/${u.id}/status`, { is_active: !u.is_active });
        toast.success(t(u.is_active ? 'users.deactivated' : 'users.activated'));
      } else {
        const { data } = await api.post(`/users/${u.id}/reset-password`);
        setTempPassword({ name: u.full_name, password: data.tempPassword });
      }
      setConfirm(null);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(tempPassword.password);
      toast.success(t('users.copied'));
    } catch {
      /* ignore */
    }
  };

  const columns = [
    {
      key: 'full_name',
      header: t('common.name'),
      sortable: true,
      render: (u) => (
        <div>
          <p className="font-medium">{u.full_name}</p>
          <p className="text-xs text-slate-400">{u.phone || ''}</p>
        </div>
      ),
    },
    { key: 'email', header: t('common.email'), sortable: true },
    {
      key: 'role',
      header: t('common.role'),
      sortable: true,
      render: (u) => t(`roles.${u.role}`),
      searchValue: (u) => t(`roles.${u.role}`),
      sortValue: (u) => t(`roles.${u.role}`),
    },
    {
      key: 'department_name',
      header: t('common.department'),
      sortable: true,
      render: (u) => localName(u, 'department_name', i18n.language) || '—',
      searchValue: (u) => localName(u, 'department_name', i18n.language),
    },
    {
      key: 'is_active',
      header: t('common.status'),
      sortable: true,
      render: (u) => <StatusBadge status={u.is_active ? 'active' : 'inactive'} />,
      searchValue: (u) => (u.is_active ? t('status.active') : t('status.inactive')),
      sortValue: (u) => (u.is_active ? 1 : 0),
    },
    {
      key: 'last_login_at',
      header: t('users.lastLogin'),
      sortable: true,
      render: (u) => (u.last_login_at ? formatDateTime(u.last_login_at) : t('common.never')),
      searchValue: () => '',
    },
    {
      key: 'actions',
      header: t('common.actions'),
      searchValue: () => '',
      render: (u) => (
        <div className="flex gap-1">
          <button className="rounded p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700" title={t('common.edit')} onClick={() => setModal({ open: true, user: u })}>
            <Pencil className="h-4 w-4" />
          </button>
          <button className="rounded p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700" title={t('users.resetPassword')} onClick={() => setConfirm({ type: 'reset', user: u })}>
            <KeyRound className="h-4 w-4" />
          </button>
          {u.id !== me.id && (
            <button
              className={`rounded p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 ${u.is_active ? 'text-red-600' : 'text-emerald-600'}`}
              title={u.is_active ? t('users.deactivate') : t('users.activate')}
              onClick={() => setConfirm({ type: 'toggle', user: u })}
            >
              {u.is_active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
            </button>
          )}
        </div>
      ),
    },
  ];

  const toolbar = (
    <>
      <select className="input !w-auto" value={filterRole} onChange={(e) => setFilterRole(e.target.value)}>
        <option value="">{t('common.role')}: {t('common.all')}</option>
        {roles.map((r) => (
          <option key={r.id} value={r.code}>
            {t(`roles.${r.code}`)}
          </option>
        ))}
      </select>
      <select className="input !w-auto" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
        <option value="">{t('common.status')}: {t('common.all')}</option>
        <option value="active">{t('status.active')}</option>
        <option value="inactive">{t('status.inactive')}</option>
      </select>
    </>
  );

  const confirmUser = confirm?.user;
  const isToggle = confirm?.type === 'toggle';

  return (
    <>
      <PageHeader
        title={t('users.title')}
        subtitle={t('users.subtitle')}
        actions={
          <button className="btn-primary" onClick={() => setModal({ open: true, user: null })}>
            <Plus className="h-4 w-4" /> {t('users.add')}
          </button>
        }
      />

      <DataTable columns={columns} data={visible} loading={loading} toolbar={toolbar} />

      <UserFormModal
        open={modal.open}
        user={modal.user}
        roles={roles}
        departments={departments}
        onClose={() => setModal({ open: false, user: null })}
        onSaved={(temp) => {
          setModal({ open: false, user: null });
          if (temp) setTempPassword(temp);
          load();
        }}
      />

      <ConfirmDialog
        open={!!confirm}
        danger={isToggle && confirmUser?.is_active}
        loading={busy}
        title={isToggle ? (confirmUser?.is_active ? t('users.deactivateTitle') : t('users.activateTitle')) : t('users.resetPassword')}
        message={
          isToggle
            ? t(confirmUser?.is_active ? 'users.deactivateMsg' : 'users.activateMsg', { name: confirmUser?.full_name })
            : t('users.resetMsg', { name: confirmUser?.full_name })
        }
        onConfirm={runConfirm}
        onCancel={() => setConfirm(null)}
      />

      <Modal open={!!tempPassword} onClose={() => setTempPassword(null)} title={t('users.tempPasswordTitle')} size="sm">
        <p className="mb-1 text-sm font-medium">{tempPassword?.name}</p>
        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{t('users.tempPasswordMsg')}</p>
        <div className="flex items-center gap-2">
          <code className="flex-1 rounded-lg bg-slate-100 px-3 py-2 font-mono text-sm dark:bg-slate-900">{tempPassword?.password}</code>
          <button className="btn-secondary" onClick={copyPassword}>
            <Copy className="h-4 w-4" /> {t('users.copy')}
          </button>
        </div>
        <div className="mt-5 flex justify-end">
          <button className="btn-primary" onClick={() => setTempPassword(null)}>
            {t('common.close')}
          </button>
        </div>
      </Modal>
    </>
  );
}