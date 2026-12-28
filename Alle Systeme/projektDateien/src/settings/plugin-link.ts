const PLAIN_EMAIL = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;
// Ohne Vorspann gilt nur als Adresse, was wie „name.de“ oder „name.de/pfad“ aussieht.
const BARE_DOMAIN = /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(\/\S*)?$/i;

/**
 * Was sich aus einer Plugin-Angabe öffnen lässt, sonst `null`. Die Angaben prüft niemand, darum nur
 * verschlüsselte Webseiten und schlichte E-Mail-Adressen, nie Dateien oder andere Programme.
 */
export function pluginLink(field: string, value: string): string | null {
  const text = value.trim();
  if (field === 'name') return null;
  if (field === 'email') return PLAIN_EMAIL.test(text) ? `mailto:${text}` : null;

  const address = BARE_DOMAIN.test(text) ? `https://${text}` : text.replace(/^http:/i, 'https:');
  if (!/^https:\/\//i.test(address) || /\s/.test(address)) return null;
  const url = URL.parse(address);
  // Ein „name@“ vor der Adresse täuscht leicht eine andere Seite vor.
  if (url === null || url.username !== '' || url.password !== '') return null;
  return url.href;
}
