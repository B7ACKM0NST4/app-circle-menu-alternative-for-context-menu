import { listen } from '@tauri-apps/api/event';
import { useEffect, useState } from 'react';
import { listPlugins, type PluginManifest } from './plugins-api.ts';

/** Die installierten Plugins, neu gelesen, sobald sich an ihnen etwas ändert. */
export function usePlugins(): readonly PluginManifest[] {
  const [plugins, setPlugins] = useState<readonly PluginManifest[]>([]);
  useEffect(() => {
    const load = () => void listPlugins().then(setPlugins);
    load();
    const changed = listen('plugins:changed', load);
    return () => {
      void changed.then((stop) => {
        stop();
      });
    };
  }, []);
  return plugins;
}
