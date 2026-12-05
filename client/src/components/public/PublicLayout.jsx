import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Truck, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { publicRoutes } from '../../config/registry.js';
import ThemeToggle from '../layout/ThemeToggle.jsx';
import LanguageToggle from '../layout/LanguageToggle.jsx';

export default function PublicLayout() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  const hasHome = publicRoutes.some((r) => r.index);
  const links = [
    ...(hasHome ? [{ to: '/', key: 'home', end: true }] : []),
    ...publicRoutes
      .filter((r) => r.nav)
      .sort((a, b) => (a.nav.order ?? 50) - (b.nav.order ?? 50))
      .map((r) => ({ to: `/${r.path}`, key: r.nav.key, end: false })),
  ];

  const linkClass = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive ? 'bg-white/20 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white'
    }`;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 bg-primary text-white shadow dark:border-b dark:border-white/10 dark:bg-navy">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4">
          <Link to="/" className="flex items-center gap-2 font-bold">
            <Truck className="h-7 w-7 text-blue-300" />
            <span className="hidden sm:inline">{t('app.name')}</span>
            <span className="sm:hidden">{t('app.short')}</span>
          </Link>

          <nav className="ml-4 hidden flex-1 items-center gap-1 lg:flex">
            {links.map((l) => (
              <NavLink key={l.key} to={l.to} end={l.end} className={linkClass}>
                {t(`publicMenu.${l.key}`)}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <LanguageToggle />
            <Link to={user ? '/dashboard' : '/login'} className="btn hidden bg-white text-primary hover:bg-slate-100 sm:inline-flex">
              {user ? t('public.openDashboard') : t('public.signIn')}
            </Link>
            <button type="button" onClick={() => setOpen((o) => !o)} className="rounded-lg p-2 hover:bg-white/10 lg:hidden">
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {open && (
          <nav className="space-y-1 border-t border-white/10 px-4 py-3 lg:hidden">
            {links.map((l) => (
              <NavLink key={l.key} to={l.to} end={l.end} onClick={() => setOpen(false)} className={linkClass}>
                {t(`publicMenu.${l.key}`)}
              </NavLink>
            ))}
            <Link
              to={user ? '/dashboard' : '/login'}
              onClick={() => setOpen(false)}
              className="mt-2 block rounded-lg bg-white px-3 py-2 text-center text-sm font-semibold text-primary"
            >
              {user ? t('public.openDashboard') : t('public.signIn')}
            </Link>
          </nav>
        )}
      </header>

      <main className="min-h-[60vh] flex-1">
        <Outlet />
      </main>

      <footer className="bg-navy text-slate-300">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 md:grid-cols-3">
          <div>
            <div className="mb-3 flex items-center gap-2 font-bold text-white">
              <Truck className="h-6 w-6 text-blue-300" /> {t('app.name')}
            </div>
            <p className="text-sm text-slate-400">{t('public.footerAbout')}</p>
          </div>
          <div>
            <p className="mb-3 font-semibold text-white">{t('public.quickLinks')}</p>
            <ul className="space-y-2 text-sm">
              {links.map((l) => (
                <li key={l.key}>
                  <Link to={l.to} className="hover:text-white">
                    {t(`publicMenu.${l.key}`)}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/login" className="hover:text-white">
                  {t('public.signIn')}
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="mb-3 font-semibold text-white">{t('public.tagline')}</p>
            <p className="text-sm text-slate-400">{t('public.address')}</p>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} {t('app.name')}. {t('public.rights')}
        </div>
      </footer>
    </div>
  );
}