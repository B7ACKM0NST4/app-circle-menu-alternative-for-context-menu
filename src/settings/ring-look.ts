import type { RingLook } from '../pie-menu/PieMenu.tsx';
import type { Settings } from './settings-api.ts';

/** Nur die Felder, die das Aussehen eines Rings beschreiben. */
export function ringLookOf(source: RingLook): RingLook {
  const { ringText, ringTextSize, ringTextFit, textColor, textOutline } = source;
  return { ringText, ringTextSize, ringTextFit, textColor, textOutline };
}

/** Das eigene Aussehen der Own Apps; ohne Wert gilt „Aussehen“. */
export function favoritesLook(settings: Settings): RingLook | undefined {
  if (settings.favoritesRingLook) return settings.favoritesRingLook;
  const { favoritesRingText } = settings;
  return favoritesRingText ? { ...ringLookOf(settings), ringText: favoritesRingText } : undefined;
}
