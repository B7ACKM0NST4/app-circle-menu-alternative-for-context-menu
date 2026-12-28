import { invoke } from '@tauri-apps/api/core';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Settings } from './settings-api.ts';

export type ResolvedTheme = 'light' | 'dark';

// So lange dauert der Sonnen- oder Mondaufgang; die Farben gleiten in derselben Zeit über.
export const SKY_MS = 5000;

// Nur als echte Farben angemeldet kann der Browser die Variablen weich überblenden.
const FADING = [
  '--bg',
  '--bg-deep',
  '--surface',
  '--surface-2',
  '--surface-3',
  '--edge',
  '--line',
  '--text',
  '--muted',
  '--accent',
  '--accent-ink',
  '--accent-hover',
  '--danger',
  '--warn',
  '--note-info-text',
  '--note-warn-text',
  '--track',
  '--hero-from',
  '--hero-to',
];

function registerColors() {
  if (!('registerProperty' in CSS)) return;
  for (const name of FADING) {
    try {
      CSS.registerProperty({
        name,
        syntax: '<color>',
        inherits: true,
        initialValue: 'transparent',
      });
    } catch {
      // Schon angemeldet.
    }
  }
}

const systemLight = () => window.matchMedia('(prefers-color-scheme: light)');

function subscribe(changed: () => void) {
  const query = systemLight();
  query.addEventListener('change', changed);
  return () => {
    query.removeEventListener('change', changed);
  };
}

/**
 * Setzt das Aussehen des Fensters und meldet, welches gerade sichtbar ist. `sky` ist während des
 * Wechsels das neue Aussehen, sonst `null`.
 */
export function useUiTheme(choice: Settings['uiTheme'] | undefined, animated: boolean) {
  const windowsIsLight = useSyncExternalStore(subscribe, () => systemLight().matches);
  const theme: ResolvedTheme | undefined =
    choice === 'auto' ? (windowsIsLight ? 'light' : 'dark') : choice;
  const shown = useRef<ResolvedTheme | undefined>(undefined);
  const [sky, setSky] = useState<ResolvedTheme | null>(null);

  useEffect(() => {
    if (theme === undefined) return;
    registerColors();
    const before = shown.current;
    shown.current = theme;
    // Beim Öffnen des Fensters und ohne sichtbare Änderung gibt es keine Animation. Der Aufgang
    // erscheint bewusst auch, wenn Windows „Animationen anzeigen“ ausgeschaltet hat.
    const animate = animated && before !== undefined && before !== theme;
    setSky(animate ? theme : null);
    document.documentElement.classList.toggle('is-theme-fading', animate);
    document.documentElement.dataset.uiTheme = theme;
    // Die Titelleiste färbt Windows selbst; ein Fehler dabei ist ohne Folgen.
    void invoke('set_title_bar', { dark: theme === 'dark' }).catch(() => undefined);
    if (!animate) return;
    const done = window.setTimeout(() => {
      setSky(null);
      document.documentElement.classList.remove('is-theme-fading');
    }, SKY_MS);
    return () => {
      window.clearTimeout(done);
    };
    // `animated` allein löst keinen Aufgang aus: Ohne neues Aussehen ist `before` gleich `theme`.
  }, [theme, animated]);

  return { theme, sky };
}
