import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api, { getErrorMessage } from '../api/axios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { localName } from '../utils/helpers.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import FormField from '../components/ui/FormField.jsx';

export default function Profile() {
  const { t, i18n } = useTranslation();
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ full_name: '', phone: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({ full_name: user.full_name, phone: user.phone || '' });
  }, [user]);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.full_name.trim()) {
      setErrors({ full_name: t('validation.required') });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await api.put('/auth/profile', { full_name: form.full_name.trim(), phone: form.phone || null });
      await refreshUser();
      toast.success(t('profile.updated'));
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-2">
          <form onSubmit={submit} className="space-y-4" noValidate>
            <FormField label={t('common.name')} error={errors.full_name} required>
              <input className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </FormField>
            <FormField label={t('common.phone')}>
              <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </FormField>
            <div className="flex justify-end">
              <button type="submit" className="btn-primary" disabled={saving}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </div>

        <div className="card space-y-3 p-6 text-sm">
          <div>
            <p className="text-slate-400">{t('common.email')}</p>
            <p className="font-medium">{user.email}</p>
          </div>
          <div>
            <p className="text-slate-400">{t('common.role')}</p>
            <p className="font-medium">{t(`roles.${user.role}`)}</p>
          </div>
          <div>
            <p className="text-slate-400">{t('common.department')}</p>
            <p className="font-medium">{localName(user, 'department_name', i18n.language) || '—'}</p>
          </div>
        </div>
      </div>
    </>
  );
}