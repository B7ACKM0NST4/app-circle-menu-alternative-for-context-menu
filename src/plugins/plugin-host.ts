import { invoke } from '@tauri-apps/api/core';
import { launchInstalledApp } from '../settings/plugins-api.ts';
import { listInstalledApps, loadSettings } from '../settings/settings-api.ts';
import type { PluginHost } from './plugin-bridge.ts';

type StoreName = 'data' | 'menu';

const read = async (id: string, name: StoreName): Promise<unknown> => {
  const json = await invoke<string | null>('plugin_store_read', { id, name });
  return json === null ? null : (JSON.parse(json) as unknown);
};

const write = (id: string, name: StoreName, value: unknown) =>
  invoke('plugin_store_write', { id, name, json: JSON.stringify(value ?? null) });

// Nur die Felder der Favoriten; alle anderen Einstellungen gehen das Plugin nichts an.
async function legacyFavorites() {
  const s = await loadSettings();
  return {
    favoritesEnabled: s.favoritesEnabled,
    favoritesCategoriesEnabled: s.favoritesCategoriesEnabled,
    favoriteApps: s.favoriteApps,
    favoriteCategories: s.favoriteCategories,
    favoriteCategoryColors: s.favoriteCategoryColors,
    favoritesNav: s.favoritesNav,
    favoritesMarkDuplicates: s.favoritesMarkDuplicates,
    favoriteIcons: s.favoriteIcons,
    iconSize: s.iconSize,
    ringText: s.ringText,
    ringTextSize: s.ringTextSize,
    ringTextFit: s.ringTextFit,
    textColor: s.textColor,
    textOutline: s.textOutline,
    sliceDisplay: s.sliceDisplay,
    sliceLayout: s.sliceLayout,
  };
}

export function pluginHost(
  id: string,
  language: string,
  resize: (height: number) => void,
): PluginHost {
  return {
    info: () => ({ language, theme: document.documentElement.dataset.theme ?? null }),
    resize,
    readData: () => read(id, 'data'),
    writeData: (value) => write(id, 'data', value),
    writeMenu: (model) => write(id, 'menu', model),
    legacyFavorites,
    listPrograms: listInstalledApps,
    launchProgram: launchInstalledApp,
    profiles: (request) => invoke('plugin_profiles', { id, request }),
  };
}
