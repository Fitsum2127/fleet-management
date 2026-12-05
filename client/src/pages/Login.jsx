import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Truck, LogIn, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { getErrorMessage } from '../api/axios.js';
import ThemeToggle from '../components/layout/ThemeToggle.jsx';
import LanguageToggle from '../components/layout/LanguageToggle.jsx';
import FormField from '../components/ui/FormField.jsx';

const DEMO_PASSWORD = 'Password@123';
const DEMOS = [
  ['admin@hawassa.edu.et', 'system_admin'],
  ['fleet@hawassa.edu.et', 'fleet_manager'],
  ['depthead@hawassa.edu.et', 'department_head'],
  ['driver@hawassa.edu.et', 'driver'],
  ['mechanic@hawassa.edu.et', 'mechanic'],
  ['gate@hawassa.edu.et', 'gatekeeper'],
  ['finance@hawassa.edu.et', 'finance'],
  ['store@hawassa.edu.et', 'storekeeper'],
];

export default function Login() {
  const { t } = useTranslation();
  const { user, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.email.trim()) errs.email = t('validation.required');
    else if (!/^\S+@\S+\.\S+$/.test(form.email)) errs.email = t('validation.email');
    if (!form.password) errs.password = t('validation.required');
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setLoading(true);
    try {
      const u = await login(form.email.trim(), form.password);
      toast.success(t('auth.welcomeBack', { name: u.full_name }));
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-16 items-center justify-between bg-primary px-4 text-white dark:border-b dark:border-white/10 dark:bg-navy sm:px-6">
        <Link to="/" className="flex items-center gap-2 font-bold">
          <Truck className="h-6 w-6 text-blue-300" />
          <span>{t('app.short')}</span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LanguageToggle />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md space-y-4">
          <div className="card p-6 sm:p-8">
            <div className="mb-6 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-white dark:bg-blue-500">
                <Truck className="h-7 w-7" />
              </div>
              <h1 className="text-xl font-bold">{t('app.name')}</h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('auth.signInSubtitle')}</p>
            </div>

            <form onSubmit={submit} className="space-y-4" noValidate>
              <FormField label={t('auth.email')} error={errors.email} required>
                <input
                  type="email"
                  className="input"
                  autoComplete="username"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </FormField>
              <FormField label={t('auth.password')} error={errors.password} required>
                <input
                  type="password"
                  className="input"
                  autoComplete="current-password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </FormField>
              <button type="submit" className="btn-primary w-full" disabled={loading}>
                <LogIn className="h-4 w-4" />
                {loading ? t('auth.signingIn') : t('auth.signIn')}
              </button>
            </form>

            <Link
              to="/"
              className="mt-4 flex items-center justify-center gap-1 text-sm text-slate-500 hover:text-blue-700 dark:text-slate-400"
            >
              <ArrowLeft className="h-4 w-4" /> {t('auth.backToSite')}
            </Link>
          </div>

          <div className="card p-4">
            <p className="text-sm font-semibold">{t('auth.demoAccounts')}</p>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">{t('auth.demoHint')}</p>
            <div className="grid grid-cols-2 gap-2">
              {DEMOS.map(([email, role]) => (
                <button
                  key={email}
                  type="button"
                  onClick={() => setForm({ email, password: DEMO_PASSWORD })}
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-left text-xs hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700"
                >
                  <span className="block font-medium">{t(`roles.${role}`)}</span>
                  <span className="block truncate text-slate-400">{email}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}