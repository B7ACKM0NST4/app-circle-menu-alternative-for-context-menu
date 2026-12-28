import { describe, expect, it } from 'vitest';
import {
  clearCategoryColor,
  colorsInUse,
  isHexColor,
  setCategoryColor,
} from './category-colors.ts';

describe('isHexColor', () => {
  it('accepts only #rrggbb', () => {
    expect(isHexColor('#1a7f37')).toBe(true);
    expect(isHexColor('#ABCDEF')).toBe(true);
    expect(isHexColor('red')).toBe(false);
    expect(isHexColor('#fff')).toBe(false);
    expect(isHexColor('#12345g')).toBe(false);
    expect(isHexColor('#123456; background: url(x)')).toBe(false);
  });
});

describe('setCategoryColor', () => {
  it('stores the color in lower case', () => {
    expect(setCategoryColor({}, 'Büro', '#AA0000')).toEqual({ Büro: '#aa0000' });
  });

  it('ignores an invalid color', () => {
    const start = {};
    expect(setCategoryColor(start, 'Büro', 'url(x)')).toBe(start);
  });

  it('can take a color away again', () => {
    expect(clearCategoryColor({ Büro: '#aa0000', Spiele: '#00aa00' }, 'Büro')).toEqual({
      Spiele: '#00aa00',
    });
  });
});

describe('colorsInUse', () => {
  it('lists only the colors categories have right now, without duplicates', () => {
    expect(colorsInUse({ A: '#aa0000', B: '#aa0000', C: '#00aa00' })).toEqual([
      '#aa0000',
      '#00aa00',
    ]);
    expect(colorsInUse({})).toEqual([]);
  });

  it('drops a color once no category uses it', () => {
    const colors = setCategoryColor({ A: '#aa0000' }, 'A', '#0000aa');
    expect(colorsInUse(colors)).toEqual(['#0000aa']);
  });
});
