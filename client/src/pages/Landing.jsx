import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../api';
import { useTheme } from '../context/ThemeContext';
import Icon from '../components/Icon';
import Badge from '../components/Badge';

const SHUTTLES = [
  ['Main Campus → Institute of Technology (IoT)', '06:30, 08:00, 10:00, 13:00, 16:30'],
  ['Main Campus → Agriculture College', '07:00, 09:00, 12:00, 15:00'],
  ['Main Campus → Referral Hospital', '07:30, 10:30, 14:00, 17:00'],
  ['IoT → Main Campus', '07:15, 09:15, 12:15, 17:15'],
];

// Photo with a gradient fallback when the image file is missing
function Photo({ src, className = '', children }) {
  return (
    <div
      className={`bg-cover bg-center ${className}`}
      style={{ backgroundImage: `url(${src}), linear-gradient(135deg,#0a2a4e,#1ea5f0)` }}
    >
      {children}
    </div>
  );
}

export default function Landing() {
  const { t, i18n } = useTranslation();
  const { theme, setTheme } = useTheme();
  const [num, setNum] = useState('');
  const [found, setFound] = useState(null);

  const toggleLang = () => {
    const next = i18n.language === 'en' ? 'am' : 'en';
    i18n.changeLanguage(next);
    localStorage.setItem('lang', next);
  };

  const track = async (e) => {
    e.preventDefault();
    if (!num.trim()) return;
    try {
      const { data } = await api.get(`/public/trip/${num.trim()}`);
      setFound(data);
    } catch (err) {
      setFound({ error: err.response?.data?.message || 'Cannot reach the server' });
    }
  };

  const stats = [
    ['60+', t('s1l')],
    ['4', t('s2l')],
    ['5K+', t('s3l')], // sample figures for the demo
    ['24/7', t('s4l')],
  ];

  const services = [
    ['bus', 'svc1t', 'svc1d', '/images/shuttle.jpg'],
    ['trip', 'svc2t', 'svc2d', '/images/trip.jpg'],
    ['wrench', 'svc3t', 'svc3d', '/images/garage.jpg'],
    ['fuel', 'svc4t', 'svc4d', '/images/fuel.jpg'],
  ];

  const why = [
    ['globe', 'why1t', 'why1d'],
    ['shield', 'why2t', 'why2d'],
    ['eye', 'why3t', 'why3d'],
    ['user', 'why4t', 'why4d'],
  ];

  return (
    <div className="min-h-screen bg-white text-slate-800 dark:bg-slate-900 dark:text-slate-100">
      {/* NAV */}
      <nav className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
          <a href="#home" className="flex items-center gap-2 font-extrabold tracking-wide text-navy dark:text-white">
            <span className="grid h-8 w-8 place-items-center rounded-sm bg-navy text-accent">
              <Icon name="bus" className="h-5 w-5" />
            </span>
            HAWASSA UNI FLEET
          </a>
          <div className="hidden flex-1 justify-center gap-8 text-xs font-medium text-slate-600 md:flex dark:text-slate-300">
            <a href="#home" className="hover:text-accent">{t('home')}</a>
            <a href="#services" className="hover:text-accent">{t('ourServices')}</a>
            <a href="#shuttles" className="hover:text-accent">{t('shuttle')}</a>
            <a href="#track" className="hover:text-accent">{t('trackBtn')}</a>
            <a href="#news" className="hover:text-accent">{t('announcements')}</a>
          </div>
          <div className="flex flex-1 items-center justify-end gap-3 md:flex-none">
            <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="text-lg" aria-label="Theme">🌓</button>
            <button onClick={toggleLang} className="rounded-sm border border-slate-300 px-2 py-1 text-xs dark:border-slate-600">
              {i18n.language === 'en' ? 'አማርኛ' : 'EN'}
            </button>
            <Link to="/login" className="btn-navy">
              {t('staffLogin')} <Icon name="arrow" className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <section
        id="home"
        className="bg-cover bg-center text-white"
        style={{
          backgroundImage:
            'linear-gradient(90deg, rgba(7,29,56,.93) 0%, rgba(7,29,56,.7) 45%, rgba(7,29,56,.15) 100%), url(/images/hero.jpg), linear-gradient(135deg,#071d38,#0a2a4e 60%,#1ea5f0)',
        }}
      >
        <div className="mx-auto max-w-6xl px-4 py-24 md:py-36">
          <div className="eyebrow">{t('heroEyebrow')}</div>
          <h1 className="mt-4 max-w-2xl text-4xl font-extrabold uppercase leading-[1.05] md:text-6xl">
            {t('heroL1')}
            <br />
            <span className="text-accent">{t('heroL2')}</span>
          </h1>
          <p className="mt-5 max-w-md text-sm text-slate-200">{t('subtitle')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/login" className="btn-primary">{t('startBtn')} <Icon name="arrow" className="h-4 w-4" /></Link>
            <a href="#services" className="btn-ghost">{t('exploreBtn')}</a>
          </div>
          <div className="mt-10 flex items-center gap-3 text-[11px] uppercase tracking-widest text-slate-300">
            <Icon name="globe" className="h-4 w-4" /> 7.0621° N, 38.4763° E
            <span className="ml-4 text-slate-400">Hawassa, Ethiopia</span>
          </div>
        </div>
      </section>

      {/* STATS */}
      <section className="bg-mist dark:bg-slate-800">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-y-6 px-4 py-8 md:grid-cols-4">
          {stats.map(([n, l], i) => (
            <div key={l} className={`px-4 ${i > 0 ? 'md:border-l md:border-slate-300 dark:md:border-slate-600' : ''}`}>
              <div className="text-4xl font-extrabold text-navy dark:text-white">{n}</div>
              <div className="text-sm text-slate-500">{l}</div>
            </div>
          ))}
        </div>
      </section>

      {/* SERVICES */}
      <section id="services" className="mx-auto max-w-6xl px-4 py-16">
        <div className="grid gap-4 md:grid-cols-2 md:items-end">
          <div>
            <div className="eyebrow">{t('ourServices')}</div>
            <h2 className="h-title mt-3 text-3xl md:text-4xl">{t('servicesTitle')}</h2>
          </div>
          <p className="text-sm text-slate-500 md:max-w-sm md:justify-self-end">{t('servicesText')}</p>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {services.map(([icon, tk, dk, img]) => (
            <div key={tk} className="card overflow-hidden bg-mist dark:bg-slate-800">
              <Photo src={img} className="h-40" />
              <div className="p-5">
                <div className="text-navy dark:text-accent"><Icon name={icon} /></div>
                <h3 className="mt-2 font-bold text-navy dark:text-white">{t(tk)}</h3>
                <p className="mt-1 min-h-[3.5rem] text-xs text-slate-500">{t(dk)}</p>
                <div className="mt-3 text-navy dark:text-accent"><Icon name="arrow" className="h-5 w-5" /></div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* NETWORK (dark) */}
      <section
        className="bg-navy-deep text-white"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,.08) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
      >
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2">
          <div>
            <div className="eyebrow">{t('networkEyebrow')}</div>
            <h2 className="mt-3 text-3xl font-extrabold uppercase leading-tight md:text-4xl">{t('networkTitle')}</h2>
            <p className="mt-4 max-w-md text-sm text-slate-300">{t('networkText')}</p>
            <div className="mt-8 grid max-w-md grid-cols-3 border border-white/30">
              {[['4', t('s2l')], ['4+', t('legendRoutes')], ['24/7', 'Operations']].map(([n, l], i) => (
                <div key={l} className={`p-4 ${i > 0 ? 'border-l border-white/30' : ''}`}>
                  <div className="text-2xl font-bold text-accent">{n}</div>
                  <div className="text-xs text-slate-300">{l}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-6">
            <svg viewBox="0 0 400 260" className="w-full">
              <g fill="none" stroke="#1ea5f0" strokeOpacity=".7" strokeWidth="1.5">
                <path d="M200 130 Q150 70 90 70" />
                <path d="M200 130 Q260 60 310 60" />
                <path d="M200 130 Q280 150 320 200" />
                <path d="M90 70 Q200 20 310 60" strokeDasharray="4 4" />
                <path d="M320 200 Q200 250 100 200" strokeDasharray="4 4" />
              </g>
              {[[200, 130, 'Main Campus', 9], [90, 70, 'IoT', 6], [310, 60, 'Agriculture', 6], [320, 200, 'Referral Hospital', 6], [100, 200, 'Lake Hawassa', 5]].map(([x, y, name, r]) => (
                <g key={name}>
                  <circle cx={x} cy={y} r={r * 2.2} fill="#1ea5f0" fillOpacity=".15" />
                  <circle cx={x} cy={y} r={r} fill="#1ea5f0" />
                  <text x={x} y={y + r + 14} textAnchor="middle" fontSize="11" fill="#fff">{name}</text>
                </g>
              ))}
            </svg>
            <ul className="hidden space-y-3 text-xs text-slate-300 lg:block">
              <li>◯ {t('legendCampuses')}</li>
              <li>— {t('legendRoutes')}</li>
              <li>◯ {t('legendHubs')}</li>
            </ul>
          </div>
        </div>
      </section>

      {/* BUILT FOR THE JOURNEY */}
      <section className="bg-white dark:bg-slate-900">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-14 md:grid-cols-2">
          <div>
            <div className="eyebrow">HU / 01 — Operations</div>
            <h2 className="h-title mt-3 text-3xl md:text-4xl">{t('builtTitle')}</h2>
            <p className="mt-4 max-w-md text-sm text-slate-500">{t('builtText')}</p>
            <a href="#why" className="mt-5 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-navy dark:text-accent">
              {t('learnMore')} <Icon name="arrow" className="h-4 w-4" />
            </a>
          </div>
          <Photo src="/images/fleet.jpg" className="h-64 rounded-sm md:h-72" />
        </div>
      </section>

      {/* TWO BANNERS */}
      <section className="grid md:grid-cols-2">
        {[['01 — Campus Shuttle', 'Fast. Safe. On time.', '/images/shuttle.jpg'], ['02 — Field Trips', 'Across the region. To every site.', '/images/trip.jpg']].map(([a, b, img]) => (
          <Photo key={a} src={img} className="relative h-44">
            <div className="absolute inset-0 bg-gradient-to-r from-navy-deep/85 to-transparent" />
            <div className="relative p-6 text-white">
              <div className="text-xs font-semibold uppercase tracking-widest">{a}</div>
              <div className="mt-1 text-xs text-slate-200">{b}</div>
            </div>
          </Photo>
        ))}
      </section>

      {/* WHY */}
      <section id="why" className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="h-title text-lg">{t('whyTitle')}</h2>
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {why.map(([icon, tk, dk], i) => (
            <div key={tk} className={`flex gap-3 ${i > 0 ? 'lg:border-l lg:border-slate-200 lg:pl-6 dark:lg:border-slate-700' : ''}`}>
              <div className="text-navy dark:text-accent"><Icon name={icon} /></div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-navy dark:text-white">{t(tk)}</div>
                <p className="mt-1 text-xs text-slate-500">{t(dk)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SHUTTLE TIMETABLE + NEWS */}
      <section id="shuttles" className="bg-mist dark:bg-slate-800">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="eyebrow">{t('ourServices')}</div>
            <h2 className="h-title mt-3 text-2xl">{t('shuttle')}</h2>
            <div className="card mt-5 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-navy text-white">
                  <tr><th className="px-4 py-3">{t('route')}</th><th className="px-4 py-3">{t('departures')}</th></tr>
                </thead>
                <tbody>
                  {SHUTTLES.map(([r, times]) => (
                    <tr key={r} className="border-t border-slate-100 dark:border-slate-700">
                      <td className="px-4 py-3 font-medium">{r}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{times}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div id="news">
            <div className="eyebrow">News</div>
            <h2 className="h-title mt-3 text-2xl">{t('announcements')}</h2>
            <ul className="mt-5 space-y-3 text-sm">
              <li className="card border-l-4 border-l-accent p-4">{t('news1')}</li>
              <li className="card border-l-4 border-l-accent p-4">{t('news2')}</li>
            </ul>
          </div>
        </div>
      </section>

      {/* TRACK */}
      <section id="track" className="bg-[#eaf3fb] dark:bg-slate-800">
        <div className="mx-auto grid max-w-6xl items-center gap-6 px-4 py-10 md:grid-cols-2">
          <div>
            <div className="eyebrow">{t('trackEyebrow')}</div>
            <h2 className="h-title mt-2 text-2xl">{t('trackTitle')}</h2>
            <p className="mt-1 text-xs text-slate-500">{t('trackText')}</p>
          </div>
          <div>
            <form onSubmit={track} className="flex gap-2">
              <input className="input !py-3" placeholder={t('trackPlaceholder')} value={num} onChange={(e) => setNum(e.target.value)} />
              <button className="btn-navy whitespace-nowrap">{t('trackBtn')} <Icon name="arrow" className="h-4 w-4" /></button>
            </form>
            {found && (
              <div className="card mt-3 p-3 text-sm">
                {found.error ? (
                  <span className="text-red-600">{found.error}</span>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <b>Trip #{found.id}</b> → {found.destination} · {found.travel_date}
                    <Badge value={found.status} />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section
        className="bg-cover bg-center text-white"
        style={{ backgroundImage: 'linear-gradient(rgba(7,29,56,.9), rgba(7,29,56,.9)), url(/images/fleet.jpg), linear-gradient(135deg,#071d38,#0a2a4e)' }}
      >
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="text-2xl font-extrabold uppercase">{t('ctaTitle')}</h2>
          <p className="mt-1 text-sm text-slate-300">{t('ctaText')}</p>
          <div className="mt-5 flex gap-3">
            <Link to="/login" className="btn-primary">{t('staffLogin')}</Link>
            <a href="#shuttles" className="btn-ghost">{t('shuttle')}</a>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-navy-deep text-slate-300">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2 text-base font-extrabold text-white">
              <span className="grid h-7 w-7 place-items-center rounded-sm bg-white/10 text-accent"><Icon name="bus" className="h-4 w-4" /></span>
              HAWASSA UNI FLEET
            </div>
            <p className="mt-2 text-slate-400">Smart Fleet & Transport Management</p>
          </div>
          <div>
            <div className="mb-2 font-bold uppercase text-white">{t('footerNav')}</div>
            <div className="space-y-1"><div>{t('home')}</div><div>{t('shuttle')}</div><div>{t('announcements')}</div></div>
          </div>
          <div>
            <div className="mb-2 font-bold uppercase text-white">{t('footerServices')}</div>
            <div className="space-y-1"><div>{t('svc1t')}</div><div>{t('svc2t')}</div><div>{t('svc3t')}</div><div>{t('svc4t')}</div></div>
          </div>
          <div>
            <div className="mb-2 font-bold uppercase text-white">{t('footerContact')}</div>
            <div className="space-y-1"><div>transport@hu.edu.et</div><div>+251 46 220 0000</div><div>Hawassa, Sidama, Ethiopia</div></div>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-[11px] text-slate-500">
          © Hawassa University Transport Services. All rights reserved.
        </div>
      </footer>
    </div>
  );
}