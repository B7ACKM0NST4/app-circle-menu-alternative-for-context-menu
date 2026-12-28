// Die übernommene Profilseite ruft das Programm über Tauri auf. Im Plugin wird diese Datei anstelle
// der Tauri-Pakete eingesetzt und übersetzt jeden Aufruf in eine Anfrage durch die Tür des Plugins.
import { request } from './profiles-api.ts';

type Args = Record<string, unknown>;

const ACTIONS: Readonly<Record<string, (args: Args) => Args>> = {
  profile_store: () => ({ action: 'read' }),
  add_category: ({ name }) => ({ action: 'addCategory', name }),
  delete_category: ({ name, keepBackup }) => ({ action: 'deleteCategory', name, keepBackup }),
  // Die Einstellungen schickt die Seite zwar mit, gespeichert werden aber die des Programms.
  save_profile: ({ category, name }) => ({ action: 'saveProfile', category, name }),
  delete_profile: ({ category, name, keepBackup }) => ({
    action: 'deleteProfile',
    category,
    name,
    keepBackup,
  }),
  set_star: ({ category, name }) => ({ action: 'setStar', category, name }),
  set_category_hotkey: ({ category, hotkey }) => ({ action: 'setHotkey', category, hotkey }),
  activate_category: ({ name }) => ({ action: 'activate', name }),
};

export async function invoke<T>(command: string, args: Args = {}): Promise<T> {
  const action = ACTIONS[command];
  if (action === undefined) throw new Error(`Nicht verfügbar: ${command}`);
  const { store } = await request(action(args));
  // Die neuen Einstellungen übernimmt das Programm selbst.
  return (command === 'activate_category' ? null : store) as T;
}

export function listen(): Promise<() => void> {
  return Promise.resolve(() => undefined);
}
