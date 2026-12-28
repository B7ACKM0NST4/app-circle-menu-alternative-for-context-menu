import { describe, expect, it } from 'vitest';
import { pluginLink } from './plugin-link.ts';

describe('pluginLink', () => {
  it('opens websites and plain e-mail addresses', () => {
    expect(pluginLink('website', 'example.de/plugin')).toBe('https://example.de/plugin');
    expect(pluginLink('github', 'http://github.com/a')).toBe('https://github.com/a');
    expect(pluginLink('discord', 'https://discord.gg/abc')).toBe('https://discord.gg/abc');
    expect(pluginLink('email', 'a@example.de')).toBe('mailto:a@example.de');
  });

  it('refuses everything else', () => {
    for (const value of [
      'folgt',
      'file:///C:/x.exe',
      'ms-settings:',
      'javascript:alert(1)',
      'https://bank.de@evil.de',
    ]) {
      expect(pluginLink('website', value), value).toBeNull();
    }
    expect(pluginLink('email', 'a@example.de?attach=x')).toBeNull();
    expect(pluginLink('name', 'example.de')).toBeNull();
  });
});
