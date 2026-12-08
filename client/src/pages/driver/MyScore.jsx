import { useTranslation } from 'react-i18next';
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';
import { Lightbulb, Trophy } from 'lucide-react';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDate, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import ChartCard from '../../components/ui/ChartCard.jsx';
import ScoreRing from '../../components/ui/ScoreRing.jsx';
import ProgressBar from '../../components/ui/ProgressBar.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import StarRating from '../../components/public/StarRating.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ErrorCard from '../../components/ui/ErrorCard.jsx';

const PENALTIES = [
  { key: 'speeding', max: 30 },
  { key: 'accidents', max: 35 },
  { key: 'feedback', max: 20 },
  { key: 'fines', max: 15 },
  { key: 'inspection', max: 15 },
];

function info(key, d, t) {
  switch (key) {
    case 'speeding':
      return t('myscore.info.speeding', { count: d.speeding_events });
    case 'accidents':
      return t('myscore.info.accidents', d.accidents);
    case 'feedback':
      return d.avg_rating === null ? t('myscore.info.noRatings') : t('myscore.info.feedback', { rating: d.avg_rating, count: d.reviews });
    case 'fines':
      return t('myscore.info.fines', { count: d.fines });
    default:
      return t('myscore.info.inspection', { done: d.trips_with_inspection, trips: d.trips });
  }
}

export default function MyScore() {
  const { t } = useTranslation();
  const score = useFetch('/scorecard/me');
  const fb = useFetch('/feedback/mine');

  if (score.error && !score.data) return <ErrorCard onRetry={() => score.reload()} />;
  if (score.loading || !score.data) return <Skeleton className="h-96 w-full" />;

  const { score: s, total_drivers: total, history } = score.data;
  const d = s.details;
  const f = fb.data;
  const maxCount = f ? Math.max(1, ...f.distribution.map((x) => x.count)) : 1;

  return (
    <>
      <PageHeader title={t('menu.myScore')} subtitle={t('myscore.subtitle', { days: d.window_days })} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card flex flex-col items-center p-6 text-center">
          <ScoreRing score={s.score} size={170} caption={t('myscore.outOf')} />
          <p className="mt-4 flex items-center gap-2 text-lg font-semibold">
            <Trophy className="h-5 w-5 text-amber-500" /> {t('myscore.rank', { rank: s.rank, total })}
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('myscore.window', { days: d.window_days })}</p>
        </div>

        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-4 font-semibold">{t('myscore.penaltyTitle')}</h2>
          <ul className="space-y-4">
            {PENALTIES.map(({ key, max }) => {
              const points = Number(d.penalties[key] || 0);
              return (
                <li key={key}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium">{t(`myscore.penalty.${key}`)}</span>
                    <span className={points > 0 ? 'font-semibold text-red-600' : 'text-emerald-600'}>
                      {points > 0 ? `-${num(points, 1)}` : '0'} / {max}
                    </span>
                  </div>
                  <ProgressBar percent={(points / max) * 100} className="my-1.5 !h-2" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">{info(key, d, t)}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <ChartCard title={t('myscore.historyTitle')}>
          {history.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-400">{t('myscore.noHistory')}</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history} margin={{ left: 0, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="period_month" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} width={35} />
                  <Tooltip />
                  <Line type="monotone" dataKey="score" stroke="#3B82F6" strokeWidth={3} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard title={t('myscore.feedbackTitle')}>
          {fb.loading || !f ? (
            <Skeleton className="h-48 w-full" />
          ) : f.reviews === 0 ? (
            <p className="py-12 text-center text-sm text-slate-400">{t('myscore.noFeedback')}</p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-3xl font-bold">{num(f.avg_rating, 1)}</p>
                <StarRating value={Math.round(f.avg_rating)} readOnly size="h-5 w-5" />
                <span className="text-sm text-slate-500 dark:text-slate-400">{t('myscore.reviews', { count: f.reviews })}</span>
              </div>
              <ul className="space-y-1.5">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = f.distribution.find((x) => x.rating === star)?.count || 0;
                  return (
                    <li key={star} className="flex items-center gap-2 text-xs">
                      <span className="w-4">{star}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div className="h-full rounded-full bg-amber-400" style={{ width: `${(count / maxCount) * 100}%` }} />
                      </div>
                      <span className="w-6 text-right text-slate-500">{count}</span>
                    </li>
                  );
                })}
              </ul>
              {f.recent.length > 0 && (
                <ul className="divide-y divide-slate-100 border-t border-slate-100 pt-2 dark:divide-slate-700 dark:border-slate-700">
                  {f.recent.slice(0, 4).map((r) => (
                    <li key={r.id} className="py-2 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status="info" label={t(`feedbackCategory.${r.category}`)} />
                        <span className="text-xs text-slate-400">{formatDate(r.created_at)}</span>
                      </div>
                      <p className="mt-1 text-slate-600 dark:text-slate-300">{r.comment}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </ChartCard>
      </div>

      <div className="card mt-6 p-5">
        <h2 className="mb-3 flex items-center gap-2 font-semibold">
          <Lightbulb className="h-5 w-5 text-amber-500" /> {t('myscore.tipsTitle')}
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
          {['tip1', 'tip2', 'tip3', 'tip4'].map((k) => (
            <li key={k}>{t(`myscore.${k}`)}</li>
          ))}
        </ul>
      </div>
    </>
  );
}