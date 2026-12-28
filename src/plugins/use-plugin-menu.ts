import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useEffect, useState } from 'react';
import { modelPaths, parseMenuModel, type MenuModel } from './menu-model.ts';

export interface PluginMenu {
  readonly model: MenuModel;
  readonly icons: Readonly<Record<string, string>>;
}

async function loadPluginMenu(): Promise<PluginMenu | null> {
  const texts = await invoke<string[]>('plugin_menus');
  // Vorerst zählt das erste Plugin, das ein Menü liefert.
  for (const text of texts) {
    let model: MenuModel | null = null;
    try {
      model = parseMenuModel(JSON.parse(text));
    } catch {
      // Eine kaputte Datei darf die Torte nicht stören.
    }
    if (model === null) continue;
    const paths = model.icons ? modelPaths(model) : [];
    const icons =
      paths.length === 0 ? {} : await invoke<Record<string, string>>('app_icons', { paths });
    return { model, icons };
  }
  return null;
}

/** Das Menü aus einem installierten Plugin, oder `null`, wenn keines eines liefert. */
export function usePluginMenu(): PluginMenu | null {
  const [menu, setMenu] = useState<PluginMenu | null>(null);

  useEffect(() => {
    const reload = () => {
      void loadPluginMenu().then(setMenu);
    };
    reload();
    const changed = listen('plugins:changed', reload);
    return () => {
      void changed.then((stop) => {
        stop();
      });
    };
  }, []);

  return menu;
}
