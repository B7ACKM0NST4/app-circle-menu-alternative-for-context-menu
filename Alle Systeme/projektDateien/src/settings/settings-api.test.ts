import { describe, expect, it } from 'vitest';
import { normalizeProgramName } from './settings-api.ts';

describe('normalizeProgramName', () => {
  it('lowercases and appends .exe when missing', () => {
    expect(normalizeProgramName('  Firefox ')).toBe('firefox.exe');
  });

  it('keeps names that already have an extension', () => {
    expect(normalizeProgramName('Notepad++.exe')).toBe('notepad++.exe');
  });

  it('leaves names alone on Linux', () => {
    expect(normalizeProgramName(' Firefox ', true)).toBe('firefox');
  });

  it('returns an empty string for blank input', () => {
    expect(normalizeProgramName('   ')).toBe('');
  });
});
