import { describe, expect, it, vi } from 'vitest';
import { answerPlugin } from './plugin-bridge.ts';
import { pluginDocument } from './plugin-document.ts';

const none = () => Promise.resolve(null);
const host = {
  info: () => ({}),
  resize: () => undefined,
  readData: none,
  writeData: none,
  writeMenu: vi.fn(none),
  legacyFavorites: none,
  listPrograms: vi.fn(() => Promise.resolve([])),
  launchProgram: vi.fn(() => Promise.resolve()),
  profiles: vi.fn(() => Promise.resolve()),
};
const ask = (method: string, permissions: string[], params?: unknown) =>
  answerPlugin({ mt: 1, id: 1, method, params }, permissions, host);

describe('answerPlugin', () => {
  it('denies a method without the permission', async () => {
    expect(await ask('programs.launch', ['menu'], { path: 'x' })).toMatchObject({
      ok: false,
      error: 'denied',
    });
    expect(host.launchProgram).not.toHaveBeenCalled();
  });

  it('answers with the permission', async () => {
    expect(await ask('programs.list', ['programs'])).toMatchObject({ ok: true, result: [] });
  });

  it('needs the menu permission to change the menu', async () => {
    expect(await ask('menu.set', ['programs'], { model: {} })).toMatchObject({ error: 'denied' });
    expect(host.writeMenu).not.toHaveBeenCalled();
  });

  it('rejects unknown methods, also inherited object names', async () => {
    expect(await ask('constructor', ['programs'])).toMatchObject({ error: 'unknown' });
  });

  it('ignores foreign messages', async () => {
    expect(await answerPlugin('hallo', [], host)).toBeNull();
  });
});

describe('pluginDocument', () => {
  it('keeps plugin code inside its script block', () => {
    const page = pluginDocument('const s = "</script><p>";');
    expect(page).toContain('<\\/script><p>');
    expect(page).toContain("default-src 'none'");
  });
});
