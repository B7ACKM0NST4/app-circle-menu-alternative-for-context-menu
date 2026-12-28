import { listen } from '@tauri-apps/api/event';
import { useEffect, useState } from 'react';
import { loadSettings, type Settings } from './settings-api.ts';

/** Setzt oder entfernt das Theme am <html>; ohne Eintrag folgt alles dem Windows-Design. */
export function applyTheme(settings: Settings) {
  const root = document.documentElement;
  const theme = settings.themeMode === 'manual' ? settings.theme : null;
  // Die langsame Blende gilt nur für „Hell“. Wer währenddessen ein anderes Theme wählt, soll nicht
  // auf das Ende warten: Die Blende wird hart abgeschaltet und die Farben springen sofort.
  const instant = theme !== 'light';
  if (instant) root.style.transition = 'none';
  if (theme === null) delete root.dataset.theme;
  else root.dataset.theme = theme;
  if (instant) {
    // Erst der Zugriff lässt den Browser die neuen Farben ohne Blende berechnen; danach darf die
    // Sperre weg, ohne dass eine neue Blende startet.
    getComputedStyle(root).getPropertyValue('color');
    root.style.removeProperty('transition');
  }
}

/** Aktuelle Einstellungen; ändert sie das Einstellungsfenster, folgt diese Ansicht sofort. */
export function useLiveSettings(): Settings | null {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    void loadSettings().then(setSettings);
    const changed = listen<Settings>('settings:changed', (event) => {
      setSettings(event.payload);
    });
    return () => {
      void changed.then((stop) => {
        stop();
      });
    };
  }, []);

  useEffect(() => {
    if (settings !== null) applyTheme(settings);
  }, [settings]);

  return settings;
}
