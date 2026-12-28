// Einstieg des Plugins „Profile Categories“: Es läuft allein in seinem Rahmen und bringt alles mit.
import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '../../i18n.ts';
import type { Settings } from '../../settings/settings-api.ts';
import '../../theme.css';
import '../../settings/SettingsApp.css';
import { call } from '../favorites/plugin-client.ts';
import { CategoriesPage } from './CategoriesPage.tsx';
import { onOptions, request, type Options } from './profiles-api.ts';

interface Info {
  readonly language: string;
  readonly theme: string | null;
}

function ProfilesPlugin() {
  const [options, setOptions] = useState<Options | null>(null);

  useEffect(() => {
    // Nur echte Änderungen übernehmen: Die Seite lädt bei neuen Einstellungen neu.
    onOptions((next) => {
      setOptions((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    });
    void request({ action: 'read' });
  }, []);

  // Die Seite lädt neu, sobald sich dieses Objekt ändert; es darf darum nur mit der Auswahl wechseln.
  const settings = useMemo(
    () => (options === null ? null : ({ ...options, profilesDir: '' } as Settings)),
    [options],
  );

  if (settings === null) return null;

  return (
    <main>
      <CategoriesPage
        settings={settings}
        change={(next) => {
          void request({
            action: 'setOptions',
            traySwitch: next.traySwitch,
            profileLayout: next.profileLayout,
            trayCategoryMenu: next.trayCategoryMenu,
            trayCategoryPosition: next.trayCategoryPosition,
          });
        }}
        onLoadProfile={(category, name) => {
          void request({ action: 'loadProfile', category, name });
        }}
      />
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
      <ProfilesPlugin />
    </I18nextProvider>,
  );
}

void start();
