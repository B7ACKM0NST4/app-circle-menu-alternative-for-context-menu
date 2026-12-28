// Einstieg des Favoriten-Plugins: Es läuft allein in seinem Rahmen und bringt alles selbst mit.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '../../i18n.ts';
import { FavoritesPage } from '../../settings/pages/FavoritesPage.tsx';
import type { Settings } from '../../settings/settings-api.ts';
import '../../theme.css';
import '../../settings/SettingsApp.css';
import { EMPTY_DATA, toMenuModel, type FavoritesData } from './favorites-data.ts';
import { call } from './plugin-client.ts';

const APPEARANCE = [
  'iconSize',
  'ringText',
  'ringTextSize',
  'ringTextFit',
  'textColor',
  'textOutline',
  'sliceDisplay',
  'sliceLayout',
] as const;

interface Info {
  readonly language: string;
  readonly theme: string | null;
}

async function save(data: FavoritesData) {
  await call('storage.set', { value: data });
  await call('menu.set', { model: toMenuModel(data) });
}

// Beim ersten Öffnen werden die bisher eingebauten Favoriten übernommen.
async function load(): Promise<FavoritesData> {
  const stored = await call<Partial<FavoritesData> | null>('storage.get');
  const found = stored ?? (await call<Partial<FavoritesData>>('legacy.favorites'));
  const data = { ...EMPTY_DATA, ...found };
  // Die Werte aus „Aussehen“ können sich seit dem letzten Speichern geändert haben.
  const current = await call<Partial<FavoritesData>>('legacy.favorites');
  const appearance = Object.fromEntries(
    APPEARANCE.flatMap((key) => (current[key] === undefined ? [] : [[key, current[key]]])),
  );
  Object.assign(data, appearance);
  // Eine früher gewählte Textlage muss neu ins Menü geschrieben werden, sonst sieht die Torte sie nicht.
  if (stored === null || data.favoritesRingText) await save(data);
  return data;
}

function FavoritesPlugin() {
  const [data, setData] = useState<FavoritesData | null>(null);

  useEffect(() => {
    void load().then(setData);
  }, []);

  if (data === null) return null;

  // Die übernommenen Seiten kennen nur `Settings`; das Plugin füllt davon seinen Teil.
  const props = {
    settings: data as Settings,
    change: (next: Settings) => {
      setData(next);
      void save(next);
    },
  };

  return (
    <main>
      <FavoritesPage {...props} />
    </main>
  );
}

async function start() {
  const info = await call<Info>('app.info');
  if (info.theme !== null) document.documentElement.dataset.theme = info.theme;
  const i18n = createI18n(info.language.startsWith('de') ? 'de' : 'en');
  const root = document.createElement('div');
  document.body.append(root);
  // Der Rahmen soll so hoch sein wie sein Inhalt.
  new ResizeObserver(() => {
    void call('ui.resize', { height: root.scrollHeight + 8 });
  }).observe(root);
  createRoot(root).render(
    <I18nextProvider i18n={i18n}>
      <FavoritesPlugin />
    </I18nextProvider>,
  );
}

void start();
