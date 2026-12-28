// Anfragen an die Profil-Schnittstelle. Jede Antwort bringt den neuen Stand mit.
import type { ProfileStore, Settings } from '../../settings/settings-api.ts';
import { call } from '../favorites/plugin-client.ts';

export type Options = Pick<
  Settings,
  | 'trigger'
  | 'hotkey'
  | 'traySwitch'
  | 'profileLayout'
  | 'trayCategoryMenu'
  | 'trayCategoryPosition'
>;

interface Reply {
  readonly store: ProfileStore;
  readonly options: Options;
}

let listener: (options: Options) => void = () => undefined;

export function onOptions(next: (options: Options) => void) {
  listener = next;
}

export async function request(body: Record<string, unknown>): Promise<Reply> {
  const reply = await call<Reply>('profiles.run', { request: body });
  listener(reply.options);
  return reply;
}
