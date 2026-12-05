import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldAlert } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import FormField from '../components/ui/FormField.jsx';

export default function ChangePassword() {
  const { t } = useTranslation();
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.currentPassword) errs.currentPassword = t('validation.required');
    if (form.newPassword.length < 8) errs.newPassword = t('validation.passwordMin');
    if (form.confirm !== form.newPassword) errs.confirm = t('validation.passwordMatch');
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      await api.put('/auth/change-password', {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      await refreshUser();
      toast.success(t('changePassword.success'));
      navigate('/');
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title={t('changePassword.title')} />
      {user.must_change_password && (
        <div className="mb-4 flex items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          {t('changePassword.forced')}
        </div>
      )}
      <div className="card max-w-lg p-6">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField label={t('changePassword.current')} error={errors.currentPassword} required>
            <input type="password" className="input" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} />
          </FormField>
          <FormField label={t('changePassword.new')} error={errors.newPassword} required>
            <input type="password" className="input" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} />
          </FormField>
          <FormField label={t('changePassword.confirm')} error={errors.confirm} required>
            <input type="password" className="input" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
          </FormField>
          <div className="flex justify-end">
            <button type="submit" className="btn-primary" disabled={saving}>
              {t('common.save')}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}