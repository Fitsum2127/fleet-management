import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import am from './locales/am.json';

const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

function merge(base, extra) {
  const out = { ...base };
  for (const [key, value] of Object.entries(extra)) {
    out[key] = isObject(value) && isObject(out[key]) ? merge(out[key], value) : value;
  }
  return out;
}

const collect = (files) => Object.keys(files).sort().reduce((acc, k) => merge(acc, files[k].default ?? files[k]), {});

// Every JSON file in locales/en and locales/am is merged on top of en.json and am.json.
const enExtra = collect(import.meta.glob('./locales/en/*.json', { eager: true }));
const amExtra = collect(import.meta.glob('./locales/am/*.json', { eager: true }));

const saved = localStorage.getItem('lang') || 'en';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: merge(en, enExtra) },
    am: { translation: merge(am, amExtra) },
  },
  lng: saved,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

document.documentElement.lang = saved;
i18n.on('languageChanged', (lng) => {
  localStorage.setItem('lang', lng);
  document.documentElement.lang = lng;
});

export default i18n;