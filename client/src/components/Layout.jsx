import { useState } from 'react';
import { NavLink, Link, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import Icon from './Icon';

// roles: null = everyone, [] = admin only
const NAV = [
  { to: '/dashboard', key: 'dashboard', roles: null },
  { to: '/trips', key: 'trips', roles: ['fleet_manager', 'dept_head', 'staff', 'driver'] },
  { to: '/vehicles', key: 'vehicles', roles: ['fleet_manager', 'mechanic', 'finance'] },
  { to: '/drivers', key: 'drivers', roles: ['fleet_manager'] },
  { to: '/fuel', key: 'fuel', roles: ['fleet_manager', 'driver', 'finance'] },
  { to: '/maintenance', key: 'maintenance', roles: ['fleet_manager', 'mechanic', 'driver', 'finance'] },
  { to: '/gate', key: 'gate', roles: ['security'] },
  { to: '/users', key: 'users', roles: [] },
  { to: '/audit', key: 'audit', roles: [] },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);

  const visible = (n) => n.roles === null || user.role === 'admin' || n.roles.includes(user.role);

  const toggleLang = () => {
    const next = i18n.language === 'en' ? 'am' : 'en';
    i18n.changeLanguage(next);
    localStorage.setItem('lang', next);
  };

  return (
    <div className="flex h-screen bg-mist text-slate-800 dark:bg-slate-900 dark:text-slate-100">
      {open && <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setOpen(false)} />}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 transform flex-col bg-navy-deep text-white transition-transform md:static md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center gap-2 border-b border-white/10 p-5 font-extrabold tracking-wide">
          <span className="grid h-8 w-8 place-items-center rounded-sm bg-white/10 text-accent"><Icon name="bus" className="h-5 w-5" /></span>
          HAWASSA UNI FLEET
        </div>
        <nav className="flex-1 space-y-1 py-4">
          {NAV.filter(visible).map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `block border-l-4 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider ${
                  isActive
                    ? 'border-accent bg-white/10 text-white'
                    : 'border-transparent text-slate-300 hover:bg-white/5'
                }`
              }
            >
              {t(n.key)}
            </NavLink>
          ))}
        </nav>
        <Link to="/" className="border-t border-white/10 p-4 text-xs text-slate-400 hover:text-accent">
          ← Public website
        </Link>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
          <button className="text-2xl md:hidden" onClick={() => setOpen(true)} aria-label="Menu">☰</button>
          <div className="flex-1" />
          <select value={theme} onChange={(e) => setTheme(e.target.value)} className="input !w-auto !py-1">
            <option value="light">☀️ Light</option>
            <option value="dark">🌙 Dark</option>
            <option value="system">💻 System</option>
          </select>
          <button onClick={toggleLang} className="rounded-sm border border-slate-300 px-3 py-1 text-sm dark:border-slate-600">
            {i18n.language === 'en' ? 'አማርኛ' : 'English'}
          </button>
          <div className="hidden text-right text-xs sm:block">
            <div className="font-semibold">{user.name}</div>
            <div className="uppercase tracking-wider text-accent">{user.role.replace('_', ' ')}</div>
          </div>
          <button onClick={logout} className="btn-danger !px-3 !py-1.5">{t('logout')}</button>
        </header>
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}