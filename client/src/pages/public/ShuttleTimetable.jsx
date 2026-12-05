import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bus, MapPin, Clock, ArrowRight } from 'lucide-react';
import api from '../../api/axios.js';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageBanner from '../../components/public/PageBanner.jsx';

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const JS_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const splitDays = (s) => String(s || '').split(',').map((d) => d.trim()).filter(Boolean);

function parseStops(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const v = JSON.parse(value);
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  }
  return [];
}

export default function ShuttleTimetable() {
  const { t } = useTranslation();
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [day, setDay] = useState('');
  const [routeId, setRouteId] = useState('');

  useEffect(() => {
    api
      .get('/shuttle/timetable')
      .then((r) => setRoutes(r.data.data || []))
      .catch(() => setRoutes([]))
      .finally(() => setLoading(false));
  }, []);

  const now = new Date();
  const todayKey = JS_DAYS[now.getDay()];
  const nowHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const visible = useMemo(
    () =>
      routes
        .filter((r) => !routeId || String(r.id) === routeId)
        .map((r) => {
          const upcoming = r.schedules
            .filter((s) => splitDays(s.days_of_week).includes(todayKey) && s.departure_time >= nowHM)
            .sort((a, b) => a.departure_time.localeCompare(b.departure_time))[0];
          return {
            ...r,
            nextId: upcoming ? upcoming.id : null,
            list: r.schedules.filter((s) => !day || splitDays(s.days_of_week).includes(day)),
          };
        })
        .filter((r) => r.list.length > 0 || !day),
    [routes, routeId, day, todayKey, nowHM]
  );

  return (
    <>
      <PageBanner icon={Bus} title={t('pub.shuttle.title')} subtitle={t('pub.shuttle.subtitle')} />

      <section className="mx-auto max-w-7xl px-4 py-10">
        <div className="card mb-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <select className="input sm:!w-64" value={routeId} onChange={(e) => setRouteId(e.target.value)}>
            <option value="">{t('pub.shuttle.allRoutes')}</option>
            {routes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <select className="input sm:!w-48" value={day} onChange={(e) => setDay(e.target.value)}>
            <option value="">{t('pub.shuttle.allDays')}</option>
            {WEEK.map((d) => (
              <option key={d} value={d}>
                {t(`days.${d}`)}
              </option>
            ))}
          </select>
          <p className="text-sm text-slate-500 dark:text-slate-400 sm:ml-auto">
            {t('pub.shuttle.today')}: <strong>{t(`days.${todayKey}`)}</strong>
          </p>
        </div>

        {loading && (
          <div className="grid gap-5 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="card p-5">
                <Skeleton className="h-6 w-2/3" />
                <Skeleton className="mt-4 h-24 w-full" />
              </div>
            ))}
          </div>
        )}

        {!loading && visible.length === 0 && <EmptyState title={t('pub.shuttle.empty')} text={t('pub.shuttle.emptyHint')} />}

        <div className="grid gap-5 md:grid-cols-2">
          {visible.map((r) => {
            const stops = parseStops(r.stops);
            return (
              <article key={r.id} className="card overflow-hidden">
                <div className="border-b border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-900/40">
                  <h2 className="font-semibold">{r.name}</h2>
                  <p className="mt-1 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                    <MapPin className="h-4 w-4" /> {r.origin} <ArrowRight className="h-3.5 w-3.5" /> {r.destination}
                  </p>
                  {stops.length > 0 && (
                    <p className="mt-2 text-xs text-slate-400">
                      {t('pub.shuttle.stops')}: {stops.join(' › ')}
                    </p>
                  )}
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                  {r.list.length === 0 && <li className="p-5 text-sm text-slate-400">{t('pub.shuttle.noTimes')}</li>}
                  {r.list.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                      <span className="flex w-20 items-center gap-1.5 text-lg font-semibold text-primary dark:text-blue-400">
                        <Clock className="h-4 w-4" /> {s.departure_time}
                      </span>
                      <span className="flex flex-1 flex-wrap gap-1">
                        {splitDays(s.days_of_week).map((d) => (
                          <span
                            key={d}
                            className={`rounded px-1.5 py-0.5 text-[11px] ${
                              d === todayKey ? 'bg-blue-100 font-semibold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {t(`days.${d}`)}
                          </span>
                        ))}
                      </span>
                      {s.plate_number && <span className="text-xs text-slate-400">{s.plate_number}</span>}
                      {s.id === r.nextId && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                          {t('pub.shuttle.next')}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}