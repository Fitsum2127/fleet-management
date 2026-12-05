import { useTranslation } from 'react-i18next';

export default function LanguageToggle() {
  const { i18n } = useTranslation();
  const current = i18n.language.startsWith('am') ? 'am' : 'en';

  return (
    <div className="flex rounded-lg bg-white/10 p-0.5 text-sm font-medium">
      {[
        ['en', 'EN'],
        ['am', 'አማ'],
      ].map(([code, label]) => (
        <button
          key={code}
          onClick={() => i18n.changeLanguage(code)}
          className={`rounded-md px-2.5 py-1 transition ${
            current === code ? 'bg-white text-primary' : 'text-white/80 hover:bg-white/10'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}