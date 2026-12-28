import { describe, expect, it } from 'vitest';
import { isItemShown, isLastShown, withItemShown } from './item-visibility.ts';
import type { Settings } from './settings-api.ts';

const settings = {
  hiddenItems: [] as string[],
  showSettingsItem: false,
  showMoreItem: true,
} as unknown as Settings;

describe('Felder ein- und ausschalten', () => {
  it('merkt sich ein abgehaktes Feld und holt es zurück', () => {
    const without = withItemShown(settings, 'redo', false);
    expect(isItemShown(without, 'redo')).toBe(false);
    expect(withItemShown(without, 'redo', true).hiddenItems).toEqual([]);
  });

  it('nutzt für „Einstellungen“ und „Mehr …“ deren Schalter', () => {
    expect(withItemShown(settings, 'settings', true).showSettingsItem).toBe(true);
    expect(withItemShown(settings, 'more', false).showMoreItem).toBe(false);
  });

  it('lässt das letzte Feld einer Ansicht nicht abhaken', () => {
    const hidden = { ...settings, hiddenItems: ['open', 'copy', 'cut', 'rename', 'delete'] };
    expect(isLastShown(hidden, 'properties')).toBe(true);
    expect(isLastShown(settings, 'properties')).toBe(false);
  });
});
