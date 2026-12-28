import { describe, expect, it } from 'vitest';
import { autoProfileName } from '../profile-name.ts';

describe('autoProfileName', () => {
  it('schreibt Jahr-Monat-Tag, Uhrzeit mit Sekunden und dann die Kategorie', () => {
    const moment = new Date(2026, 11, 21, 9, 5, 7);
    expect(autoProfileName('Büro', moment)).toBe('2026-12-21 09-05-07 Büro');
  });
});
