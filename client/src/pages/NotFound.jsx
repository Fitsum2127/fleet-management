import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-6xl font-bold text-primary dark:text-blue-400">404</p>
      <p className="text-slate-600 dark:text-slate-300">{t('errors.notFound')}</p>
      <Link to="/" className="btn-primary">
        {t('menu.dashboard')}
      </Link>
    </div>
  );
}