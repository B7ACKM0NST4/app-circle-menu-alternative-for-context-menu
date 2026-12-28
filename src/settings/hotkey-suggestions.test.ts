import { describe, expect, it } from 'vitest';
import de from '../../public/locales/de/common.json';
import en from '../../public/locales/en/common.json';
import { DEFAULT_HOTKEY, hotkeySuggestions } from './hotkey-suggestions.ts';
import { isSupportedKey, pressedKey } from './settings-api.ts';

const free = { nativeTrigger: 'none', nativeHotkey: DEFAULT_HOTKEY } as const;

describe('Vorschläge für Tastenkombinationen', () => {
  it.each([true, false])('sind erlaubt, verschieden und beschriftet (KDE: %s)', (onKde) => {
    const suggestions = hotkeySuggestions(free, onKde);
    expect(new Set(suggestions.map(({ hotkey }) => JSON.stringify(hotkey))).size).toBe(
      suggestions.length,
    );
    for (const { id, hotkey } of suggestions) {
      expect(isSupportedKey(hotkey.key)).toBe(true);
      expect(hotkey.ctrl || hotkey.alt || hotkey.shift || hotkey.win).toBe(true);
      expect(de.settings.suggestions[id]).toBeTruthy();
      expect(en.settings.suggestions[id]).toBeTruthy();
    }
  });

  it('nehmen beim Aufnehmen den Buchstaben, der auf der Taste steht', () => {
    expect(pressedKey({ key: 'y', code: 'KeyZ' })).toBe('KeyY');
    expect(pressedKey({ key: '@', code: 'KeyQ' })).toBe('KeyQ');
    expect(pressedKey({ key: ' ', code: 'Space' })).toBe('Space');
  });

  it('lassen die Kombination für das normale Menü weg', () => {
    const ids = hotkeySuggestions({ ...free, nativeTrigger: 'hotkey' }, false).map(({ id }) => id);
    expect(ids).not.toContain('standard');
  });
});
