import { useTranslation } from 'react-i18next';
import { ShieldCheck, Eye, Gauge, HeartHandshake, Info } from 'lucide-react';
import PageBanner from '../../components/public/PageBanner.jsx';

const VALUES = [
  { key: 'safety', icon: ShieldCheck },
  { key: 'transparency', icon: Eye },
  { key: 'efficiency', icon: Gauge },
  { key: 'service', icon: HeartHandshake },
];

const ROLES = [
  'system_admin', 'fleet_manager', 'department_head', 'driver', 'mechanic', 'gatekeeper', 'finance', 'storekeeper',
];

export default function About() {
  const { t } = useTranslation();

  return (
    <>
      <PageBanner icon={Info} title={t('pub.about.title')} subtitle={t('pub.about.subtitle')} />

      <section className="mx-auto max-w-7xl px-4 py-12">
        <div className="grid gap-8 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold">{t('pub.about.missionTitle')}</h2>
            <p className="mt-3 text-slate-600 dark:text-slate-300">{t('pub.about.missionText')}</p>
            <p className="mt-3 text-slate-600 dark:text-slate-300">{t('pub.about.missionText2')}</p>
          </div>
          <div className="card p-6">
            <h3 className="font-semibold">{t('pub.about.coverTitle')}</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
              {['cover1', 'cover2', 'cover3', 'cover4', 'cover5'].map((c) => (
                <li key={c} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary dark:bg-blue-400" />
                  {t(`pub.about.${c}`)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="bg-white py-12 dark:bg-slate-800/50">
        <div className="mx-auto max-w-7xl px-4">
          <h2 className="text-center text-2xl font-bold">{t('pub.about.valuesTitle')}</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {VALUES.map(({ key, icon: Icon }) => (
              <div key={key} className="rounded-xl border border-slate-200 p-5 text-center dark:border-slate-700">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-primary dark:bg-blue-500/20 dark:text-blue-300">
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="font-semibold">{t(`pub.about.value.${key}.title`)}</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t(`pub.about.value.${key}.text`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12">
        <h2 className="text-2xl font-bold">{t('pub.about.rolesTitle')}</h2>
        <p className="mt-2 max-w-3xl text-slate-500 dark:text-slate-400">{t('pub.about.rolesIntro')}</p>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {ROLES.map((code) => (
            <div key={code} className="card p-5">
              <h3 className="font-semibold text-primary dark:text-blue-400">{t(`roles.${code}`)}</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t(`pub.about.role.${code}`)}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}