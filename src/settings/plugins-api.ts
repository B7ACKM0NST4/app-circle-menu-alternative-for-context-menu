import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';

export interface PluginManifest {
  readonly id: string;
  readonly name: string;
  // Name in anderen Sprachen, zum Beispiel `{ en: … }`, und das Aufgaben-Symbol.
  readonly names?: Readonly<Record<string, string>>;
  readonly icon?: string;
  readonly version: string;
  readonly description: string;
  readonly permissions: readonly string[];
  readonly author?: PluginAuthor | null;
  readonly details?: string;
  readonly preview?: string | null;
  readonly previewEn?: string | null;
  // Beschreibung und Erklärung in anderen Sprachen.
  readonly descriptions?: Readonly<Record<string, string>>;
  readonly detailTexts?: Readonly<Record<string, string>>;
  // Vorschlag des Plugins für seinen Platz in der Navigation.
  readonly place?: string;
}

export interface PluginInspection {
  readonly manifest: PluginManifest;
  readonly installedVersion: string | null;
  // Neu, mit mehr Rechten oder anderem Autor: dann wird vor dem Installieren gefragt.
  readonly needsConsent: boolean;
}

/** Angaben der Person, die das Plugin geschrieben hat; ungeprüft. */
export interface PluginAuthor {
  readonly name: string;
  readonly email: string;
  readonly discord: string;
  readonly github: string;
  readonly website: string;
}

export const listPlugins = () => invoke<PluginManifest[]>('list_plugins');

export const inspectPlugin = (file: string) => invoke<PluginInspection>('inspect_plugin', { file });

// Die angezeigten Rechte gehen mit: Nur ihnen wurde zugestimmt.
export const installPlugin = (file: string, permissions: readonly string[]) =>
  invoke<PluginManifest>('install_plugin', { file, permissions });

/** Öffnet die Dateiauswahl für ein Plugin-Paket; `null`, wenn abgebrochen wurde. */
export async function choosePluginFile(title: string): Promise<string | null> {
  const chosen = await open({
    multiple: false,
    directory: false,
    title,
    filters: [{ name: 'ZIP', extensions: ['zip'] }],
  });
  return typeof chosen === 'string' ? chosen : null;
}

export const removePlugin = (id: string) => invoke<null>('remove_plugin', { id });

export const pluginCode = (id: string) => invoke<string>('plugin_code', { id });

export const launchInstalledApp = (path: string) => invoke<null>('launch_installed_app', { path });
