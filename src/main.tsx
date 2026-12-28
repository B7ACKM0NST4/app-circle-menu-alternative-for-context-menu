import { getCurrentWindow } from '@tauri-apps/api/window';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from './i18n.ts';
import { OverlayApp } from './overlay/OverlayApp.tsx';
import { SettingsApp } from './settings/SettingsApp.tsx';
import './theme.css';
import { systemLanguage } from './use-language.ts';

// Beide Fenster laden dieselbe Seite; das Fenster-Label entscheidet, was erscheint.
const isOverlay = getCurrentWindow().label === 'overlay';
// Das Overlay muss durchsichtig sein, damit nur die Torte zu sehen ist.
if (isOverlay) document.documentElement.classList.add('is-overlay');

// Das Programm bringt sein eigenes Menü mit; das eingebaute Browser-Kontextmenü („Aktualisieren“,
// „Speichern unter“, „Untersuchen“ …) soll in keinem Fenster erscheinen, auch nicht in Feldern.
document.addEventListener('contextmenu', (event) => {
  event.preventDefault();
});

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <I18nextProvider i18n={createI18n(systemLanguage())}>
      {isOverlay ? <OverlayApp /> : <SettingsApp />}
    </I18nextProvider>
  </React.StrictMode>,
);
