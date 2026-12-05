import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MessageSquare, CheckCircle2, Loader2 } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import FormField from '../../components/ui/FormField.jsx';
import PageBanner from '../../components/public/PageBanner.jsx';
import StarRating from '../../components/public/StarRating.jsx';

const CATEGORIES = ['driving', 'cleanliness', 'delay', 'safety', 'other'];

export default function PassengerFeedback() {
  const { t } = useTranslation();
  const toast = useToast();
  const [search] = useSearchParams();
  const [targets, setTargets] = useState({ vehicles: [], routes: [] });
  const [kind, setKind] = useState(search.get('route') ? 'route' : 'vehicle');
  const [form, setForm] = useState({
    vehicle_id: search.get('vehicle') || '',
    shuttle_route_id: search.get('route') || '',
    rating: 0,
    category: 'other',
    comment: '',
    contact: '',
  });
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    api.get('/feedback/targets').then((r) => setTargets(r.data)).catch(() => {});
  }, []);

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (kind === 'vehicle' && !form.vehicle_id) errs.vehicle_id = t('validation.required');
    if (kind === 'route' && !form.shuttle_route_id) errs.shuttle_route_id = t('validation.required');
    if (!form.rating) errs.rating = t('pub.feedback.ratingRequired');
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSending(true);
    try {
      const payload = {
        rating: form.rating,
        category: form.category,
        comment: form.comment.trim() || undefined,
        contact: form.contact.trim() || undefined,
      };
      if (kind === 'vehicle') payload.vehicle_id = Number(form.vehicle_id);
      else payload.shuttle_route_id = Number(form.shuttle_route_id);
      await api.post('/feedback/public', payload);
      setDone(true);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setSending(false);
    }
  };

  const again = () => {
    setForm((f) => ({ ...f, rating: 0, category: 'other', comment: '', contact: '' }));
    setDone(false);
  };

  return (
    <>
      <PageBanner icon={MessageSquare} title={t('pub.feedback.title')} subtitle={t('pub.feedback.subtitle')} />

      <section className="mx-auto max-w-2xl px-4 py-10">
        {done ? (
          <div className="card p-8 text-center">
            <CheckCircle2 className="mx-auto mb-3 h-14 w-14 text-emerald-500" />
            <h2 className="text-xl font-semibold">{t('pub.feedback.thanksTitle')}</h2>
            <p className="mt-2 text-slate-500 dark:text-slate-400">{t('pub.feedback.thanksText')}</p>
            <button type="button" className="btn-primary mt-6" onClick={again}>
              {t('pub.feedback.another')}
            </button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="card space-y-5 p-6">
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1 dark:bg-slate-900/50">
              {['vehicle', 'route'].map((k) => (
                <button
                  type="button"
                  key={k}
                  onClick={() => setKind(k)}
                  className={`rounded-md py-2 text-sm font-medium transition ${
                    kind === k ? 'bg-white shadow dark:bg-slate-700' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t(`pub.feedback.kind.${k}`)}
                </button>
              ))}
            </div>

            {kind === 'vehicle' ? (
              <FormField label={t('pub.feedback.vehicle')} error={errors.vehicle_id} required>
                <select className="input" value={form.vehicle_id} onChange={(e) => set('vehicle_id', e.target.value)}>
                  <option value="">{t('common.select')}</option>
                  {targets.vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plate_number} - {v.make} {v.model}
                    </option>
                  ))}
                </select>
              </FormField>
            ) : (
              <FormField label={t('pub.feedback.route')} error={errors.shuttle_route_id} required>
                <select className="input" value={form.shuttle_route_id} onChange={(e) => set('shuttle_route_id', e.target.value)}>
                  <option value="">{t('common.select')}</option>
                  {targets.routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </FormField>
            )}

            <div>
              <p className="label">
                {t('pub.feedback.rating')} <span className="text-red-600">*</span>
              </p>
              <StarRating value={form.rating} onChange={(n) => set('rating', n)} />
              {form.rating > 0 && (
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t(`pub.feedback.stars.${form.rating}`)}</p>
              )}
              {errors.rating && <p className="mt-1 text-xs text-red-600">{errors.rating}</p>}
            </div>

            <FormField label={t('pub.feedback.category')}>
              <select className="input" value={form.category} onChange={(e) => set('category', e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`feedbackCategory.${c}`)}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label={t('pub.feedback.comment')}>
              <textarea
                className="input"
                rows={4}
                maxLength={1000}
                placeholder={t('pub.feedback.commentPlaceholder')}
                value={form.comment}
                onChange={(e) => set('comment', e.target.value)}
              />
            </FormField>

            <FormField label={t('pub.feedback.contact')} hint={t('pub.feedback.contactHint')}>
              <input className="input" maxLength={150} value={form.contact} onChange={(e) => set('contact', e.target.value)} />
            </FormField>

            <button type="submit" className="btn-primary w-full" disabled={sending}>
              {sending && <Loader2 className="h-4 w-4 animate-spin" />}
              {sending ? t('pub.feedback.sending') : t('pub.feedback.submit')}
            </button>
            <p className="text-center text-xs text-slate-400">{t('pub.feedback.qrHint')}</p>
          </form>
        )}
      </section>
    </>
  );
}