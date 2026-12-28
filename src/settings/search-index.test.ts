import { describe, expect, it } from 'vitest';
import german from '../../public/locales/de/common.json';
import { search } from './search-index.ts';

// Löst einen Punkt-Schlüssel in der deutschen Sprachdatei auf; fehlt er, bleibt der Schlüssel.
function translate(key: string): string {
  const found = key
    .split('.')
    .reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], german);
  return typeof found === 'string' ? found : key;
}

describe('search', () => {
  it('findet eine Einstellung und nennt Seite und Karte', () => {
    expect(search('Windows starten', translate)).toContainEqual(
      expect.objectContaining({ page: 'general', section: 'start' }),
    );
  });

  it('liefert ohne Suchwort nichts', () => {
    expect(search('  ', translate)).toEqual([]);
  });

  it('hat für jeden Eintrag einen Text in der Sprachdatei', () => {
    const missing = search('.', translate).filter(({ label }) => label.startsWith('settings.'));
    expect(missing).toEqual([]);
  });
});
