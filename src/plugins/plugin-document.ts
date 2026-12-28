import windowStyle from '../settings/SettingsWindow.css?raw';

// Baut die Seite, in der ein Plugin läuft. Die Richtlinie verbietet jede Verbindung nach außen,
// auch zur Schnittstelle des Programms; erlaubt ist nur, was schon in der Seite steht.
const POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data:',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

// Die einzige Tür des Plugins: Fragen an das Programm als Nachricht, Antwort als Promise.
const PRELUDE = `
(() => {
  const waiting = new Map();
  let next = 0;
  let watching = false;
  // Mehrere dürfen offen sein: Die Karten hängen nicht mehr zusammen und beginnen geschlossen.
  const freeCards = () => {
    for (const card of document.querySelectorAll('details.expander:not([data-freed])')) {
      card.dataset.freed = '';
      card.removeAttribute('name');
      card.open = false;
    }
  };
  addEventListener('message', (event) => {
    // Das Programm sagt, ob sein Fenster gerade hell oder dunkel ist.
    if (event.source === parent && event.data?.mtTheme) {
      document.documentElement.dataset.uiTheme = event.data.mtTheme;
      document.documentElement.dataset.uiMotion = event.data.animated ? 'on' : 'off';
      if (event.data.multiple && !watching) {
        watching = true;
        new MutationObserver(freeCards).observe(document.body, { childList: true, subtree: true });
        freeCards();
      }
      return;
    }
    if (event.source !== parent || event.data?.mt !== 1) return;
    const call = waiting.get(event.data.id);
    if (!call) return;
    waiting.delete(event.data.id);
    if (event.data.ok) call.resolve(event.data.result);
    else call.reject(new Error(event.data.error));
  });
  window.menuTorte = Object.freeze({
    call(method, params) {
      const id = ++next;
      parent.postMessage({ mt: 1, id, method, params }, '*');
      return new Promise((resolve, reject) => waiting.set(id, { resolve, reject }));
    },
  });
})();
`;

// Jedes Plugin, auch ein fremdes, sieht damit aus wie das Programm: dieselben Farben, Karten,
// Schalter und Knöpfe. Nur der Aufbau des Fensters selbst (zwei Spalten, feste Höhe) entfällt.
const STYLE = `${windowStyle}
/* Stärker als das Farbschema, das ein Plugin selbst mitbringt, sonst wird der Rahmen undurchsichtig. */
:root { color-scheme: dark !important; }
:root[data-ui-theme='light'] { color-scheme: light !important; }
html, body { background: transparent !important; }
body.settings-window.plugin-page {
  display: block;
  height: auto;
  margin: 0;
  padding: 0;
  overflow: visible;
}`;

export function pluginDocument(code: string): string {
  // Ein „</script“ im Plugin-Text darf den Skriptblock nicht vorzeitig beenden.
  const safeCode = code.replace(/<\/(script)/gi, '<\\/$1');
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<style>${STYLE}</style></head><body class="settings-window plugin-page">
<script>${PRELUDE}</script>
<script>${safeCode}</script>
</body></html>`;
}
