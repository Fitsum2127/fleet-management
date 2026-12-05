import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Megaphone } from 'lucide-react';
import { usePaged } from '../../hooks/usePaged.js';
import { formatDate } from '../../utils/format.js';
import SearchInput from '../../components/ui/SearchInput.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageBanner from '../../components/public/PageBanner.jsx';

export default function Announcements() {
  const { t } = useTranslation();
  const { data, meta, loading, params, setFilter, setPage } = usePaged('/announcements/public', { pageSize: 6 });
  const [open, setOpen] = useState({});

  return (
    <>
      <PageBanner icon={Megaphone} title={t('pub.news.title')} subtitle={t('pub.news.subtitle')} />

      <section className="mx-auto max-w-4xl px-4 py-10">
        <SearchInput
          className="mb-6"
          value={params.q || ''}
          onChange={(q) => setFilter({ q })}
          placeholder={t('pub.news.search')}
        />

        {loading && (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card p-5">
                <Skeleton className="h-5 w-1/2" />
                <Skeleton className="mt-3 h-14 w-full" />
              </div>
            ))}
          </div>
        )}

        {!loading && data.length === 0 && <EmptyState icon={Megaphone} title={t('pub.news.empty')} />}

        <div className="space-y-4">
          {data.map((a) => {
            const expanded = !!open[a.id];
            const long = a.body.length > 220;
            return (
              <article key={a.id} className="card p-5">
                <p className="text-xs text-slate-400">
                  {t('pub.news.postedOn')} {formatDate(a.created_at)}
                </p>
                <h2 className="mt-1 text-lg font-semibold">{a.title}</h2>
                <p className={`mt-2 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300 ${expanded ? '' : 'line-clamp-3'}`}>
                  {a.body}
                </p>
                {long && (
                  <button
                    type="button"
                    onClick={() => setOpen((o) => ({ ...o, [a.id]: !expanded }))}
                    className="mt-2 text-sm font-medium text-blue-700 hover:underline dark:text-blue-400"
                  >
                    {expanded ? t('pub.news.readLess') : t('pub.news.readMore')}
                  </button>
                )}
              </article>
            );
          })}
        </div>

        {!loading && meta.pages > 1 && (
          <div className="card mt-6 overflow-hidden">
            <Pagination meta={meta} onPage={setPage} />
          </div>
        )}
      </section>
    </>
  );
}