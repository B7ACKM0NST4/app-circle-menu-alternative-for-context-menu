import { describe, expect, it } from 'vitest';
import { modelPaths, parseMenuModel } from '../menu-model.ts';
import { EMPTY_DATA, toMenuModel } from './favorites-data.ts';

const path = 'C:\\Menu\\Firefox.lnk';
const data = {
  ...EMPTY_DATA,
  favoritesCategoriesEnabled: true,
  favoriteCategories: ['Netz'],
  favoriteApps: [{ name: 'Firefox', path, categories: ['Netz'], showOutside: false }],
};

describe('favorites menu', () => {
  it('survives the check of the program', () => {
    const model = parseMenuModel(toMenuModel(data));
    expect(model?.apps[0]?.children?.[0]).toMatchObject({ label: 'Firefox', path });
    expect(model?.root).toBeUndefined();
  });

  it('is empty when switched off', () => {
    expect(toMenuModel({ ...data, favoritesEnabled: false }).apps).toEqual([]);
  });

  it('accepts programs from the Linux start menu', () => {
    const linux = '/usr/share/applications/firefox.desktop';
    const model = parseMenuModel({ apps: [{ id: 'a', label: 'Firefox', path: linux }] });
    expect(model && modelPaths(model)).toEqual([linux]);
  });

  it('drops network paths and other files', () => {
    const bad = ['\\\\server\\x.lnk', 'C:\\x.exe', '//server/x.desktop', '/bin/sh'].map((p) => ({
      id: p,
      label: p,
      path: p,
    }));
    const model = parseMenuModel({ apps: bad });
    expect(model?.apps).toEqual([]);
    expect(model && modelPaths(model)).toEqual([]);
  });
});
