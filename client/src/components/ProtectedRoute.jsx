import { Link, Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

function Forbidden() {
  const { t } = useTranslation();
  return (
    <div className="card mx-auto mt-10 max-w-md p-8 text-center">
      <ShieldOff className="mx-auto mb-3 h-10 w-10 text-red-500" />
      <h2 className="text-lg font-semibold">{t('errors.forbiddenTitle')}</h2>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('errors.forbidden')}</p>
      <Link to="/dashboard" className="btn-primary mt-5">
        {t('menu.dashboard')}
      </Link>
    </div>
  );
}

export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-300 border-t-primary" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (user.must_change_password && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  if (roles && !roles.includes(user.role)) return <Forbidden />;
  return children;
}