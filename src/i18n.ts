import i18next, { type i18n } from 'i18next';
import { initReactI18next } from 'react-i18next';
import de from '../public/locales/de/common.json';
import deLinux from '../public/locales/de/linux.json';
import en from '../public/locales/en/common.json';
import enLinux from '../public/locales/en/linux.json';
import { isLinux } from './platform.ts';

// Die Texte liegen als JSON in public/locales und werden hier fest eingebunden,
// damit die Torte ohne Netzwerkzugriff sofort beschriftet ist.
export function createI18n(language: 'de' | 'en', linux = isLinux): i18n {
  const instance = i18next.createInstance();
  void instance.use(initReactI18next).init({
    lng: language,
    fallbackLng: 'de',
    defaultNS: 'common',
    ns: ['common'],
    // Kopien, denn die Linux-Texte unten werden direkt hineingeschrieben.
    resources: { de: { common: structuredClone(de) }, en: { common: structuredClone(en) } },
    interpolation: { escapeValue: false },
    initAsync: false,
  });
  // Unter Linux ersetzen eigene Texte nur die Stellen, die von Windows sprechen.
  if (linux) {
    instance.addResourceBundle('de', 'common', deLinux, true, true);
    instance.addResourceBundle('en', 'common', enLinux, true, true);
  }
  return instance;
}
