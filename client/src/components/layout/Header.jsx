import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Menu, PanelLeftClose, PanelLeftOpen, User, KeyRound, LogOut, Globe } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import LanguageToggle from './LanguageToggle.jsx';
import NotificationBell from './NotificationBell.jsx';
import GlobalSearch from './GlobalSearch.jsx';

export default function Header({ onMenu, collapsed, onToggleCollapse }) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const initials = user.full_name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 bg-primary px-3 text-white shadow dark:border-b dark:border-white/10 dark:bg-navy sm:gap-3 sm:px-4">
      <button type="button" onClick={onMenu} className="rounded-lg p-2 hover:bg-white/10 lg:hidden" aria-label={t('common.openMenu')}>
        <Menu className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={onToggleCollapse}
        className="hidden rounded-lg p-2 hover:bg-white/10 lg:inline-flex"
        aria-label={t('common.collapse')}
      >
        {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
      </button>

      <GlobalSearch />

      <div className="ml-auto flex items-center gap-2">
        <ThemeToggle />
        <LanguageToggle />
        <NotificationBell />

        <div className="relative" ref={ref}>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-sm font-bold text-primary"
          >
            {initials}
          </button>
          {open && (
            <div className="absolute right-0 top-full mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-800 shadow-xl dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
              <div className="border-b border-slate-200 p-4 dark:border-slate-700">
                <p className="truncate font-semibold">{user.full_name}</p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                <p className="mt-1 text-xs font-medium text-blue-600 dark:text-blue-400">{t(`roles.${user.role}`)}</p>
              </div>
              <Link to="/profile" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-700">
                <User className="h-4 w-4" /> {t('menu.profile')}
              </Link>
              <Link to="/change-password" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-700">
                <KeyRound className="h-4 w-4" /> {t('menu.changePassword')}
              </Link>
              <Link to="/" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-700">
                <Globe className="h-4 w-4" /> {t('auth.backToSite')}
              </Link>
              <button type="button" onClick={handleLogout} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-red-600 hover:bg-slate-50 dark:hover:bg-slate-700">
                <LogOut className="h-4 w-4" /> {t('common.logout')}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}