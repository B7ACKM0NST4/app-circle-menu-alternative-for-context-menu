// Tasten und Maustasten einer Kombination: was erlaubt ist und wie es heißt.
import type { Hotkey } from './settings-api.ts';

// Muss zu `virtual_key` in hook.rs passen: nur Buchstaben, Ziffern, F1–F12 und die Leertaste.
const SUPPORTED_KEY = /^(Key[A-Z]|Digit\d|F([1-9]|1[0-2])|Space)$/;

export function isSupportedKey(code: string): boolean {
  return SUPPORTED_KEY.test(code);
}

/**
 * Die gedrückte Taste als Name für `hotkey.key`. Bei Buchstaben zählt, was auf der Taste steht: Auf
 * deutschen Tastaturen heißt die Taste „Y“ im Browser „KeyZ“, der Auslöser sucht aber das Zeichen.
 */
export function pressedKey(event: { readonly key: string; readonly code: string }): string {
  return /^[a-z]$/i.test(event.key) ? `Key${event.key.toUpperCase()}` : event.code;
}

// Maustasten stehen in `hotkey.key` als „Mouse…“; muss zu `HOTKEY_MOUSE` in hook.rs passen.
const MOUSE_KEYS: Readonly<Record<number, string>> = {
  0: 'MouseLeft',
  1: 'MouseMiddle',
  2: 'MouseRight',
  3: 'MouseX1',
  4: 'MouseX2',
};

const MOUSE_NAMES: Readonly<Record<string, string>> = {
  MouseLeft: 'Linke Maustaste',
  MouseMiddle: 'Mittlere Maustaste',
  MouseRight: 'Rechte Maustaste',
  MouseX1: 'Maustaste „Zurück“',
  MouseX2: 'Maustaste „Vor“',
};

/** Die wählbaren Maustasten mit ihren Namen, für die Auswahlliste. */
export const MOUSE_OPTIONS: readonly { readonly key: string; readonly name: string }[] =
  Object.entries(MOUSE_NAMES).map(([key, name]) => ({ key, name }));

export function isMouseKey(key: string): boolean {
  return key in MOUSE_NAMES;
}

/** Die Taste für `MouseEvent.button` (0 links, 1 Mitte, 2 rechts, 3 Zurück, 4 Vor), sonst null. */
export function mouseKeyFor(button: number): string | null {
  return MOUSE_KEYS[button] ?? null;
}

/** Die Teile der Kombination einzeln; `modifier` ist wahr bei Zusatztasten (Strg, Alt, Umschalt, Win). */
export function hotkeyParts(hotkey: Hotkey): { label: string; modifier: boolean }[] {
  const modifiers = [
    hotkey.ctrl && 'Strg',
    hotkey.alt && 'Alt',
    hotkey.shift && 'Umschalt',
    hotkey.win && 'Win',
  ].filter((name) => name !== false);
  return [
    ...modifiers.map((label) => ({ label, modifier: true })),
    { label: MOUSE_NAMES[hotkey.key] ?? hotkey.key.replace(/^Key|^Digit/, ''), modifier: false },
  ];
}

export function describeHotkey(hotkey: Hotkey): string {
  const parts = [
    hotkey.ctrl && 'Strg',
    hotkey.alt && 'Alt',
    hotkey.shift && 'Umschalt',
    hotkey.win && 'Win',
    MOUSE_NAMES[hotkey.key] ?? hotkey.key.replace(/^Key|^Digit/, ''),
  ];
  return parts.filter((part) => part !== false).join(' + ');
}
