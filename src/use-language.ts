import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { Settings } from './settings/settings-api.ts';

/** Die Sprache, die Windows vorgibt. */
export const systemLanguage = (): 'de' | 'en' =>
  navigator.language.startsWith('de') ? 'de' : 'en';

/** Stellt die gewählte Sprache ohne Neustart ein. */
export function useLanguage(choice: Settings['language'] | undefined) {
  const { i18n } = useTranslation();
  useEffect(() => {
    if (choice === undefined) return;
    const language = choice === 'auto' ? systemLanguage() : choice;
    document.documentElement.lang = language;
    void i18n.changeLanguage(language);
  }, [choice, i18n]);
}
