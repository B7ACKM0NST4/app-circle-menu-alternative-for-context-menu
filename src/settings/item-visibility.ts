import { MENU_VIEWS, slicesOfView } from '../profiles/views.ts';
import type { Settings } from './settings-api.ts';

// „Einstellungen“ und „Mehr …“ haben eigene Schalter; alle anderen Felder stehen in einer Liste.
const SWITCHED = ['settings', 'more'];

export function isItemShown(settings: Settings, id: string): boolean {
  if (id === 'settings') return settings.showSettingsItem;
  if (id === 'more') return settings.showMoreItem;
  return !settings.hiddenItems.includes(id);
}

export function withItemShown(settings: Settings, id: string, shown: boolean): Settings {
  if (id === 'settings') return { ...settings, showSettingsItem: shown };
  if (id === 'more') return { ...settings, showMoreItem: shown };
  const others = settings.hiddenItems.filter((hidden) => hidden !== id);
  return { ...settings, hiddenItems: shown ? others : [...others, id] };
}

/** Das letzte Feld einer Ansicht bleibt an, sonst wäre das Circle Menu dort leer. */
export function isLastShown(settings: Settings, id: string): boolean {
  if (SWITCHED.includes(id) || !isItemShown(settings, id)) return false;
  return MENU_VIEWS.some((view) => {
    const ids = slicesOfView(view);
    if (ids === null || !ids.includes(id)) return false;
    return !ids.some(
      (other) => other !== id && !SWITCHED.includes(other) && isItemShown(settings, other),
    );
  });
}
