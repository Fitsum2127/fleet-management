import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import Header from './Header.jsx';
import Breadcrumbs from './Breadcrumbs.jsx';
import ErrorBoundary from '../ErrorBoundary.jsx';

export default function Layout() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar') === 'collapsed');
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setMobileOpen(false), [location.pathname]);

  const toggleCollapse = () => {
    setCollapsed((c) => {
      localStorage.setItem('sidebar', c ? 'open' : 'collapsed');
      return !c;
    });
  };

  return (
    <div className="flex min-h-screen">
      <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenu={() => setMobileOpen(true)} collapsed={collapsed} onToggleCollapse={toggleCollapse} />
        <main className="flex-1 p-4 sm:p-6">
          <Breadcrumbs />
          <ErrorBoundary key={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}