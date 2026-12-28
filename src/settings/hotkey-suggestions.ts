// Vorschläge für die Tastenkombination. Alle lassen sich drücken, während die andere Hand an der Maus
// bleibt.
import { sameHotkey, type Hotkey, type Settings } from './settings-api.ts';

export interface HotkeySuggestion {
  readonly id: 'standard' | 'shiftSpace' | 'altQ' | 'winSpace';
  readonly hotkey: Hotkey;
}

const NO_MODIFIERS = { ctrl: false, alt: false, shift: false, win: false };

export const DEFAULT_HOTKEY: Hotkey = { ...NO_MODIFIERS, ctrl: true, alt: true, key: 'Space' };

const STANDARD: HotkeySuggestion = { id: 'standard', hotkey: DEFAULT_HOTKEY };
const ALT_Q: HotkeySuggestion = {
  id: 'altQ',
  hotkey: { ...NO_MODIFIERS, alt: true, key: 'KeyQ' },
};
const SHIFT_SPACE: HotkeySuggestion = {
  id: 'shiftSpace',
  hotkey: { ...NO_MODIFIERS, ctrl: true, shift: true, key: 'Space' },
};

const COMMON: readonly HotkeySuggestion[] = [STANDARD, SHIFT_SPACE, ALT_Q];

// Windows und GNOME belegen die Windows-Taste in diesen Kombinationen selbst, KDE nicht.
const KDE: readonly HotkeySuggestion[] = [
  STANDARD,
  { id: 'winSpace', hotkey: { ...NO_MODIFIERS, win: true, key: 'Space' } },
  ALT_Q,
];

/** Die passenden Vorschläge, ohne die Kombination, die schon das normale Menü öffnet. */
export function hotkeySuggestions(
  settings: Pick<Settings, 'nativeTrigger' | 'nativeHotkey'>,
  onKde: boolean,
): readonly HotkeySuggestion[] {
  if (onKde) return KDE;
  return COMMON.filter(
    ({ hotkey }) =>
      settings.nativeTrigger !== 'hotkey' || !sameHotkey(hotkey, settings.nativeHotkey),
  );
}
