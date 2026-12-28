import { describe, expect, it } from 'vitest';
import {
  addCategory,
  addFavorite,
  addToBox,
  appsInBox,
  moveToBox,
  moveWithinBox,
  removeCategory,
  removeFromBox,
  renameCategory,
  reorderWithinBox,
  setAppCategory,
  setAllShowText,
  setShowOutside,
  toggleShowText,
} from './favorites-edit.ts';
import type { FavoriteApp } from './settings-api.ts';

const firefox: FavoriteApp = {
  name: 'Firefox',
  path: 'C:\\Menu\\Firefox.lnk',
  categories: [],
  showOutside: true,
};

describe('favorites-edit', () => {
  it('adds a favorite only once', () => {
    const once = addFavorite([], { name: 'Firefox', path: firefox.path });
    expect(addFavorite(once, { name: 'Firefox', path: firefox.path })).toHaveLength(1);
  });

  it('rejects empty, too long and duplicate category names', () => {
    expect(addCategory([], '   ')).toBeNull();
    expect(addCategory([], 'x'.repeat(31))).toBeNull();
    expect(addCategory(['Büro'], 'büro')).toBeNull();
    expect(addCategory(['Büro'], ' Spiele ')).toEqual(['Büro', 'Spiele']);
  });

  it('allows a program in several categories', () => {
    const one = setAppCategory([firefox], firefox.path, 'Büro', true);
    const two = setAppCategory(one, firefox.path, 'Internet', true);
    expect(two[0]?.categories).toEqual(['Büro', 'Internet']);
    expect(setAppCategory(two, firefox.path, 'Büro', false)[0]?.categories).toEqual(['Internet']);
  });

  it('renames a category and keeps its programs, place and color', () => {
    const inBüro = setAppCategory([firefox], firefox.path, 'Büro', true);
    const result = renameCategory(['A', 'Büro'], inBüro, { Büro: '#aa0000' }, 'Büro', ' Arbeit ');
    expect(result?.categories).toEqual(['A', 'Arbeit']);
    expect(result?.apps[0]?.categories).toEqual(['Arbeit']);
    expect(result?.colors).toEqual({ Arbeit: '#aa0000' });
  });

  it('refuses an empty or already used name when renaming', () => {
    expect(renameCategory(['A', 'B'], [], {}, 'A', '  ')).toBeNull();
    expect(renameCategory(['A', 'B'], [], {}, 'A', 'b')).toBeNull();
    expect(renameCategory(['A', 'B'], [], {}, 'A', 'a')).not.toBeNull();
  });

  it('sorts programs within a category without touching other places', () => {
    const a = { name: 'A', path: 'a', categories: ['K'], showOutside: false };
    const x = { name: 'X', path: 'x', categories: [], showOutside: true };
    const b = { name: 'B', path: 'b', categories: ['K'], showOutside: false };
    const moved = moveWithinBox([a, x, b], 'b', 'K', -1);
    expect(moved.map((app) => app.path)).toEqual(['b', 'x', 'a']);
    expect(moveWithinBox([a, x, b], 'a', 'K', -1)).toEqual([a, x, b]);
  });

  it('drops a program onto another one and shifts those between', () => {
    const inK = (path: string) => ({ name: path, path, categories: ['K'], showOutside: false });
    const list = [inK('a'), inK('b'), inK('c')];
    expect(reorderWithinBox(list, 'a', 'K', 'c').map((app) => app.path)).toEqual(['b', 'c', 'a']);
    expect(reorderWithinBox(list, 'c', 'K', 'a').map((app) => app.path)).toEqual(['c', 'a', 'b']);
    expect(reorderWithinBox(list, 'b', 'K', 'b')).toBe(list);
  });

  it('removes a deleted category from every program', () => {
    const inBoth = setAppCategory([firefox], firefox.path, 'Büro', true);
    const result = removeCategory(['Büro'], inBoth, 'Büro');
    expect(result.categories).toEqual([]);
    expect(result.apps[0]?.categories).toEqual([]);
  });

  it('switches the outer circle per program', () => {
    expect(setShowOutside([firefox], firefox.path, false)[0]?.showOutside).toBe(false);
    const all = setAllShowText([firefox, { ...firefox, path: 'b' }], false);
    expect(all.every((app) => app.showText === false)).toBe(true);
    expect(toggleShowText(all, firefox.path)[0]?.showText).toBe(true);
  });
});

describe('boxes', () => {
  it('lists a program without category in the outer default circle', () => {
    expect(appsInBox([firefox], null)).toHaveLength(1);
    expect(appsInBox([firefox], 'Büro')).toHaveLength(0);
  });

  it('keeps a program in the outer circle when its last category goes away', () => {
    const inOffice = removeFromBox(addToBox([firefox], firefox.path, 'Büro'), firefox.path, null);
    expect(appsInBox(inOffice, null)).toHaveLength(0);
    const back = removeFromBox(inOffice, firefox.path, 'Büro');
    expect(appsInBox(back, null)).toHaveLength(1);
  });

  it('never removes a program from its only circle', () => {
    expect(appsInBox(removeFromBox([firefox], firefox.path, null), null)).toHaveLength(1);
  });

  it('moves a program between circles without losing it', () => {
    const moved = moveToBox([firefox], firefox.path, null, 'Büro');
    expect(appsInBox(moved, 'Büro')).toHaveLength(1);
    expect(appsInBox(moved, null)).toHaveLength(0);
  });
});
