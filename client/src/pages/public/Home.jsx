import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CalendarClock, MapPin, Fuel, Wrench, QrCode, MessageSquare, Truck, Users,
  CheckCircle2, Gauge, Star, ArrowRight,
} from 'lucide-react';
import api from '../../api/axios.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { formatDate, num } from '../../utils/format.js';
import Skeleton from '../../components/ui/Skeleton.jsx';

const STATS = [
  { key: 'vehicles', icon: Truck, value: (s) => s.vehicles },
  { key: 'drivers', icon: Users, value: (s) => s.drivers },
  { key: 'trips', icon: CheckCircle2, value: (s) => s.completed_trips },
  { key: 'km', icon: Gauge, value: (s) => s.total_km },
  { key: 'rating', icon: Star, value: (s) => (s.avg_rating === null ? '—' : s.avg_rating) },
];

const FEATURES = [
  { key: 'requests', icon: CalendarClock },
  { key: 'tracking', icon: MapPin },
  { key: 'fuel', icon: Fuel },
  { key: 'maintenance', icon: Wrench },
  { key: 'gate', icon: QrCode },
  { key: 'feedback', icon: MessageSquare },
];

const STEPS = ['submit', 'head', 'assign', 'pass'];

export default function Home() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [news, setNews] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get('/public/stats').then((r) => r.data).catch(() => null),
      api.get('/announcements/public', { params: { limit: 3 } }).then((r) => r.data.data).catch(() => []),
    ]).then(([s, n]) => {
      setStats(s);
      setNews(n);
      setLoading(false);
    });
  }, []);

  return (
    <>
      <section className="bg-gradient-to-br from-primary via-blue-900 to-navy text-white dark:from-navy dark:via-slate-900 dark:to-slate-950">
        <div className="mx-auto max-w-7xl px-4 pb-20 pt-14 sm:pt-20">
          <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-blue-100">
            {t('pub.home.badge')}
          </span>
          <h1 className="mt-4 max-w-3xl text-3xl font-bold leading-tight sm:text-5xl">{t('pub.home.title')}</h1>
          <p className="mt-4 max-w-2xl text-lg text-blue-100">{t('pub.home.subtitle')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={user ? '/dashboard' : '/login'} className="btn bg-white !px-5 !py-3 text-primary hover:bg-slate-100">
              {user ? t('pub.home.ctaDashboard') : t('pub.home.ctaSignIn')} <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/shuttle" className="btn border border-white/40 !px-5 !py-3 text-white hover:bg-white/10">
              {t('pub.home.ctaShuttle')}
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto -mt-10 max-w-7xl px-4">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          {STATS.map(({ key, icon: Icon, value }) => (
            <div key={key} className="card p-4 text-center">
              <Icon className="mx-auto mb-2 h-6 w-6 text-primary dark:text-blue-400" />
              {loading ? (
                <Skeleton className="mx-auto h-7 w-16" />
              ) : (
                <p className="text-2xl font-bold">
                  {stats ? (typeof value(stats) === 'number' ? num(value(stats), 0) : value(stats)) : '—'}
                </p>
              )}
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t(`pub.home.stat.${key}`)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16">
        <h2 className="text-center text-2xl font-bold sm:text-3xl">{t('pub.home.featuresTitle')}</h2>
        <p className="mx-auto mt-2 max-w-2xl text-center text-slate-500 dark:text-slate-400">{t('pub.home.featuresSubtitle')}</p>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ key, icon: Icon }) => (
            <div key={key} className="card p-6 transition hover:shadow-md">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-primary dark:bg-blue-500/20 dark:text-blue-300">
                <Icon className="h-6 w-6" />
              </div>
              <h3 className="font-semibold">{t(`pub.home.f.${key}.title`)}</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t(`pub.home.f.${key}.text`)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white py-16 dark:bg-slate-800/50">
        <div className="mx-auto max-w-7xl px-4">
          <h2 className="text-center text-2xl font-bold sm:text-3xl">{t('pub.home.stepsTitle')}</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-4">
            {STEPS.map((s, i) => (
              <div key={s} className="relative rounded-xl border border-slate-200 p-5 dark:border-slate-700">
                <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-white dark:bg-blue-500">
                  {i + 1}
                </span>
                <h3 className="font-semibold">{t(`pub.home.step.${s}.title`)}</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t(`pub.home.step.${s}.text`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-2xl font-bold sm:text-3xl">{t('pub.home.newsTitle')}</h2>
          <Link to="/news" className="flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline dark:text-blue-400">
            {t('pub.home.newsAll')} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {loading &&
            [1, 2, 3].map((i) => (
              <div key={i} className="card p-5">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="mt-3 h-16 w-full" />
              </div>
            ))}
          {!loading && news.length === 0 && <p className="text-slate-500 md:col-span-3">{t('pub.home.newsEmpty')}</p>}
          {news.map((n) => (
            <article key={n.id} className="card p-5">
              <p className="text-xs text-slate-400">{formatDate(n.created_at)}</p>
              <h3 className="mt-1 font-semibold">{n.title}</h3>
              <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm text-slate-500 dark:text-slate-400">{n.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-primary text-white dark:bg-navy">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-10 md:flex-row md:items-center">
          <div>
            <h2 className="text-xl font-bold sm:text-2xl">{t('pub.home.feedbackTitle')}</h2>
            <p className="mt-1 max-w-xl text-blue-100">{t('pub.home.feedbackText')}</p>
          </div>
          <Link to="/feedback" className="btn bg-white !px-5 !py-3 text-primary hover:bg-slate-100">
            {t('pub.home.feedbackCta')} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </>
  );
}