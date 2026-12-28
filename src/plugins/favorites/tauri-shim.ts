// Die übernommenen Einstellungs-Seiten rufen das Programm über Tauri auf. Im Plugin gibt es das
// nicht; beim Bauen wird diese Datei anstelle der Tauri-Pakete eingesetzt und fragt über die Tür
// des Plugins.
import { call } from './plugin-client.ts';

export function invoke<T>(command: string): Promise<T> {
  if (command === 'list_installed_apps') return call<T>('programs.list');
  return Promise.reject(new Error(`Nicht verfügbar: ${command}`));
}

export function listen(): Promise<() => void> {
  return Promise.resolve(() => undefined);
}
