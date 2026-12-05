import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Mail, MapPin, Phone, Clock, CheckCircle2, Loader2, Send } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import FormField from '../../components/ui/FormField.jsx';
import PageBanner from '../../components/public/PageBanner.jsx';

const INFO = [
  { key: 'address', icon: MapPin },
  { key: 'phone', icon: Phone },
  { key: 'email', icon: Mail },
  { key: 'hours', icon: Clock },
];

const EMPTY = { name: '', email: '', subject: '', message: '' };

export default function Contact() {
  const { t } = useTranslation();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.name.trim()) errs.name = t('validation.required');
    if (!form.email.trim()) errs.email = t('validation.required');
    else if (!/^\S+@\S+\.\S+$/.test(form.email)) errs.email = t('validation.email');
    if (!form.subject.trim()) errs.subject = t('validation.required');
    if (!form.message.trim()) errs.message = t('validation.required');
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSending(true);
    try {
      await api.post('/contact/public', {
        name: form.name.trim(),
        email: form.email.trim(),
        subject: form.subject.trim(),
        message: form.message.trim(),
      });
      setDone(true);
      setForm(EMPTY);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <PageBanner icon={Mail} title={t('pub.contact.title')} subtitle={t('pub.contact.subtitle')} />

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          {INFO.map(({ key, icon: Icon }) => (
            <div key={key} className="card flex gap-4 p-5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-primary dark:bg-blue-500/20 dark:text-blue-300">
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold">{t(`pub.contact.info.${key}`)}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t(`pub.contact.infoText.${key}`)}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-3">
          {done ? (
            <div className="card p-8 text-center">
              <CheckCircle2 className="mx-auto mb-3 h-14 w-14 text-emerald-500" />
              <h2 className="text-xl font-semibold">{t('pub.contact.thanksTitle')}</h2>
              <p className="mt-2 text-slate-500 dark:text-slate-400">{t('pub.contact.thanksText')}</p>
              <button type="button" className="btn-primary mt-6" onClick={() => setDone(false)}>
                {t('pub.contact.another')}
              </button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="card space-y-4 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label={t('pub.contact.name')} error={errors.name} required>
                  <input className="input" maxLength={120} value={form.name} onChange={set('name')} />
                </FormField>
                <FormField label={t('pub.contact.email')} error={errors.email} required>
                  <input type="email" className="input" value={form.email} onChange={set('email')} />
                </FormField>
              </div>
              <FormField label={t('pub.contact.subject')} error={errors.subject} required>
                <input className="input" maxLength={200} value={form.subject} onChange={set('subject')} />
              </FormField>
              <FormField label={t('pub.contact.message')} error={errors.message} required>
                <textarea className="input" rows={6} maxLength={5000} value={form.message} onChange={set('message')} />
              </FormField>
              <button type="submit" className="btn-primary" disabled={sending}>
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {sending ? t('pub.contact.sending') : t('pub.contact.send')}
              </button>
            </form>
          )}
        </div>
      </section>
    </>
  );
}