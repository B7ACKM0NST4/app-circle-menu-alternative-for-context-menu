import type { InstalledApp } from '../settings/settings-api.ts';

// Gängige Webbrowser, wie sie im Startmenü heißen; Zusätze wie „GX Browser“ dürfen folgen.
const BROWSERS = [
  'brave',
  'chromium',
  'firefox',
  'floorp',
  'google chrome',
  'librewolf',
  'microsoft edge',
  'opera',
  'tor browser',
  'vivaldi',
  'waterfox',
  'zen browser',
];
const MAX_BROWSERS = 8;

/** Die installierten Webbrowser, als Beispiel-Apps für den dritten Ring. */
export function findBrowsers(apps: readonly InstalledApp[]): InstalledApp[] {
  return apps
    .filter(({ name }) => {
      const lower = name.toLowerCase();
      return BROWSERS.some((browser) => lower === browser || lower.startsWith(`${browser} `));
    })
    .slice(0, MAX_BROWSERS);
}
