import { Sun, Moon, Monitor } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../context/ThemeContext.jsx';

const options = [
  ['light', Sun],
  ['dark', Moon],
  ['system', Monitor],
];

export default function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const { t } = useTranslation();

  return (
    <div className="flex rounded-lg bg-white/10 p-0.5">
      {options.map(([value, Icon]) => (
        <button
          key={value}
          title={t(`common.${value}`)}
          onClick={() => setTheme(value)}
          className={`rounded-md p-1.5 transition ${
            theme === value ? 'bg-white text-primary' : 'text-white/80 hover:bg-white/10'
          }`}
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </div>
  );
}