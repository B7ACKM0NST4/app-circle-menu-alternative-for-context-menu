import { describe, expect, it } from 'vitest';
import { createI18n } from './i18n.ts';

const allTexts = (language: 'de' | 'en') =>
  JSON.stringify(createI18n(language, true).getResourceBundle(language, 'common'));

describe('texts on Linux', () => {
  it.each(['de', 'en'] as const)('never mention Windows (%s)', (language) => {
    expect(allTexts(language)).not.toMatch(/Windows|Explorer|\.exe/);
  });

  it('keep all other texts', () => {
    expect(createI18n('de', true).t('desktop.menu.copy')).toBe('Kopieren');
    expect(createI18n('de', false).t('settings.autostart')).toBe('Mit Windows starten');
  });
});
