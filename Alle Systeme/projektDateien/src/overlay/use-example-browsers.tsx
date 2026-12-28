import { invoke } from '@tauri-apps/api/core';
import { useEffect, useState } from 'react';
import type { PieMenuItem } from '../pie-menu/PieMenu.tsx';
import { appIcon } from '../plugins/model-to-pie.tsx';
import { launchInstalledApp } from '../settings/plugins-api.ts';
import { listInstalledApps } from '../settings/settings-api.ts';
import { findBrowsers } from './example-browsers.ts';

async function loadBrowsers(): Promise<PieMenuItem[]> {
  const browsers = findBrowsers(await listInstalledApps());
  const paths = browsers.map(({ path }) => path);
  const icons = await invoke<Record<string, string>>('app_icons', { paths });
  return browsers.map(({ name, path }) => ({
    id: path,
    label: name,
    icon: appIcon(icons[path]),
    onSelect: () => {
      void launchInstalledApp(path);
    },
  }));
}

/** Die Button des dritten Rings, solange er zum Ausprobieren eingeschaltet ist. */
export function useExampleBrowsers(enabled: boolean): readonly PieMenuItem[] | undefined {
  const [items, setItems] = useState<readonly PieMenuItem[]>();

  useEffect(() => {
    if (enabled) void loadBrowsers().then(setItems);
  }, [enabled]);

  return enabled ? items : undefined;
}
