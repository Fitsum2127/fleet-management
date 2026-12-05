import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Home, ChevronRight } from 'lucide-react';
import { menuItems } from '../../config/registry.js';
import { humanize } from '../../utils/format.js';

export default function Breadcrumbs() {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const parts = pathname.split('/').filter(Boolean);
  if (!parts.length || pathname === '/dashboard') return null;

  const crumbs = parts.map((seg, i) => {
    const path = `/${parts.slice(0, i + 1).join('/')}`;
    const item = menuItems.find((m) => m.path === path);
    let label;
    if (item) label = t(`menu.${item.key}`, { defaultValue: humanize(seg) });
    else if (/^\d+$/.test(seg)) label = `#${seg}`;
    else label = t(`crumb.${seg}`, { defaultValue: humanize(seg) });
    return { path, label };
  });

  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-sm text-slate-500 dark:text-slate-400">
      <Link to="/dashboard" className="flex items-center gap-1 hover:text-blue-700 dark:hover:text-blue-400">
        <Home className="h-4 w-4" />
        <span className="sr-only">{t('common.home')}</span>
      </Link>
      {crumbs.map((c, i) => (
        <span key={c.path} className="flex items-center gap-1">
          <ChevronRight className="h-4 w-4 text-slate-300" />
          {i === crumbs.length - 1 ? (
            <span className="font-medium text-slate-700 dark:text-slate-200">{c.label}</span>
          ) : (
            <Link to={c.path} className="hover:text-blue-700 dark:hover:text-blue-400">
              {c.label}
            </Link>
          )}
        </span>
      ))}
    </nav>
  );
}