import { homeDir } from '@tauri-apps/api/path';
import { open } from '@tauri-apps/plugin-dialog';
import { isLinux } from '../platform.ts';

// Ohne bisherigen Ordner beginnt die Auswahl dort, von wo aus man alles findet.
const defaultStart = () => (isLinux ? homeDir() : Promise.resolve('C:\\'));

/** Öffnet die Ordnerauswahl; gibt den gewählten Pfad zurück oder null, wenn abgebrochen wurde. */
export async function chooseFolder(current: string, title: string): Promise<string | null> {
  const chosen = await open({
    directory: true,
    multiple: false,
    defaultPath: current === '' ? await defaultStart() : current,
    title,
  });
  return typeof chosen === 'string' ? chosen : null;
}
