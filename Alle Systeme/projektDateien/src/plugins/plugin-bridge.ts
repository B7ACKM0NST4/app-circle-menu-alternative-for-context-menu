import type { InstalledApp } from '../settings/settings-api.ts';

/** Was das Programm für genau ein Plugin tun kann. */
export interface PluginHost {
  readonly info: () => unknown;
  readonly resize: (height: number) => void;
  readonly readData: () => Promise<unknown>;
  readonly writeData: (value: unknown) => Promise<unknown>;
  readonly writeMenu: (model: unknown) => Promise<unknown>;
  // Die bisher eingebauten Favoriten, damit das Favoriten-Plugin sie übernehmen kann.
  readonly legacyFavorites: () => Promise<unknown>;
  readonly listPrograms: () => Promise<InstalledApp[]>;
  readonly launchProgram: (path: string) => Promise<unknown>;
  // Prüfung und Ausführung liegen in Rust (plugin_profiles.rs).
  readonly profiles: (request: unknown) => Promise<unknown>;
}

export interface PluginReply {
  readonly mt: 1;
  readonly id: number;
  readonly ok: boolean;
  readonly result?: unknown;
  readonly error?: string;
}

type Method = (params: unknown, host: PluginHost) => Promise<unknown>;

const param = (params: unknown, name: string): unknown =>
  (params as Record<string, unknown> | null | undefined)?.[name];

// Jede Frage, die ein Plugin stellen darf, mit dem Recht, das sie braucht. Was hier nicht steht,
// gibt es für Plugins nicht.
const METHODS: Readonly<Record<string, { permission: string | null; run: Method }>> = {
  'app.info': {
    permission: null,
    run: (_params, host) => Promise.resolve(host.info()),
  },
  'ui.resize': {
    permission: null,
    run: (params, host) => {
      const height = Number(param(params, 'height'));
      if (Number.isFinite(height)) host.resize(height);
      return Promise.resolve(null);
    },
  },
  'storage.get': { permission: null, run: (_params, host) => host.readData() },
  'storage.set': {
    permission: null,
    run: (params, host) => host.writeData(param(params, 'value')),
  },
  'menu.set': {
    permission: 'menu',
    run: (params, host) => host.writeMenu(param(params, 'model')),
  },
  'legacy.favorites': {
    permission: 'programs',
    run: (_params, host) => host.legacyFavorites(),
  },
  'programs.list': {
    permission: 'programs',
    run: (_params, host) => host.listPrograms(),
  },
  'profiles.run': {
    permission: 'profiles',
    run: (params, host) => host.profiles(param(params, 'request')),
  },
  'programs.launch': {
    permission: 'programs',
    run: (params, host) => {
      const path = param(params, 'path');
      if (typeof path !== 'string') return Promise.reject(new Error('invalid'));
      return host.launchProgram(path);
    },
  },
};

/** Beantwortet eine Nachricht aus dem Plugin-Rahmen; fremde Nachrichten ergeben `null`. */
export async function answerPlugin(
  message: unknown,
  permissions: readonly string[],
  host: PluginHost,
): Promise<PluginReply | null> {
  const { mt, id, method, params } = (message ?? {}) as Record<string, unknown>;
  if (mt !== 1 || typeof id !== 'number' || typeof method !== 'string') return null;

  const entry = Object.hasOwn(METHODS, method) ? METHODS[method] : undefined;
  if (entry === undefined) return { mt: 1, id, ok: false, error: 'unknown' };
  if (entry.permission !== null && !permissions.includes(entry.permission)) {
    return { mt: 1, id, ok: false, error: 'denied' };
  }
  try {
    return { mt: 1, id, ok: true, result: await entry.run(params, host) };
  } catch {
    // Keine inneren Fehlertexte an das Plugin weitergeben.
    return { mt: 1, id, ok: false, error: 'failed' };
  }
}
