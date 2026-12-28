import { describe, expect, it } from 'vitest';
import { localizePlugin, pluginName } from './plugin-name.ts';

const plugin = {
  id: 'mt-test',
  name: 'Mein Plugin',
  names: { en: 'My Plugin' },
  version: '1.0.0',
  description: '',
  permissions: [],
};

describe('pluginName', () => {
  it('nimmt auf Deutsch den Namen, sonst den englischen', () => {
    expect(pluginName(plugin, 'de-DE')).toBe('Mein Plugin');
    expect(pluginName(plugin, 'en')).toBe('My Plugin');
    expect(pluginName(plugin, 'fr')).toBe('My Plugin');
  });

  it('bleibt ohne Übersetzung beim Namen', () => {
    expect(pluginName({ ...plugin, names: {} }, 'en')).toBe('Mein Plugin');
  });
});

describe('localizePlugin', () => {
  it('uses the English texts where there are any and keeps German otherwise', () => {
    const translated = { ...plugin, description: 'Deutsch', descriptions: { en: 'English' } };
    expect(localizePlugin(translated, 'en').description).toBe('English');
    expect(localizePlugin(translated, 'de').description).toBe('Deutsch');
    expect(localizePlugin({ ...plugin, description: 'Deutsch' }, 'en').description).toBe('Deutsch');
  });
});
