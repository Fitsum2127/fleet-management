import { NavLink, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Truck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { menuItems, MENU_GROUPS } from '../../config/registry.js';

export default function Sidebar({ collapsed, mobileOpen, onClose }) {
  const { t } = useTranslation();
  const { user } = useAuth();

  const allowed = menuItems.filter((i) => !i.roles || i.roles.includes(user.role));
  const groups = MENU_GROUPS.map((g) => ({ key: g, items: allowed.filter((i) => i.group === g) })).filter(
    (g) => g.items.length
  );

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={onClose} />}
      <aside
        className={`fixed top-0 z-40 flex h-screen w-64 flex-col border-r border-white/10 bg-primary text-white transition-all duration-200 dark:bg-navy lg:sticky ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0 ${collapsed ? 'lg:w-20' : 'lg:w-64'}`}
      >
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-white/10 px-5">
          <Link to="/dashboard" className="flex min-w-0 flex-1 items-center gap-3">
            <Truck className="h-7 w-7 shrink-0 text-blue-300" />
            <span className={`truncate text-lg font-bold ${collapsed ? 'lg:hidden' : ''}`}>{t('app.short')}</span>
          </Link>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-white/10 lg:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto p-3">
          {groups.map((g) => (
            <div key={g.key}>
              {g.key !== 'main' && (
                <>
                  <p className={`mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45 ${collapsed ? 'lg:hidden' : ''}`}>
                    {t(`menuGroup.${g.key}`)}
                  </p>
                  {collapsed && <div className="mx-3 mb-1 hidden border-t border-white/10 lg:block" />}
                </>
              )}
              <div className="space-y-1">
                {g.items.map(({ key, path, icon: Icon }) => {
                  const end = allowed.some((o) => o.path !== path && o.path.startsWith(`${path}/`));
                  return (
                    <NavLink
                      key={`${key}-${path}`}
                      to={path}
                      end={end}
                      title={t(`menu.${key}`)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                          isActive ? 'bg-white/20 text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'
                        } ${collapsed ? 'lg:justify-center' : ''}`
                      }
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{t(`menu.${key}`)}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className={`shrink-0 border-t border-white/10 p-4 text-xs text-white/60 ${collapsed ? 'lg:hidden' : ''}`}>
          {t('app.tagline')}
        </div>
      </aside>
    </>
  );
}