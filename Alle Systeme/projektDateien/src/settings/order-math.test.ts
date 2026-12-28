import { describe, expect, it } from 'vitest';
import { mergeSubsetOrder, moveToIndex, sliceIndexAt } from './order-math.ts';

describe('moveToIndex', () => {
  it('schiebt ein Stück nach vorn und die anderen rücken nach', () => {
    expect(moveToIndex(['a', 'b', 'c', 'd'], 'd', 1)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('schiebt ein Stück nach hinten', () => {
    expect(moveToIndex(['a', 'b', 'c', 'd'], 'a', 2)).toEqual(['b', 'c', 'a', 'd']);
  });

  it('lässt die Reihenfolge bei unbekannter Kennung oder gleicher Stelle unverändert', () => {
    const order = ['a', 'b'];
    expect(moveToIndex(order, 'x', 0)).toBe(order);
    expect(moveToIndex(order, 'a', 0)).toBe(order);
    expect(moveToIndex(order, 'a', 5)).toBe(order);
  });
});

describe('mergeSubsetOrder', () => {
  it('setzt die Stücke des Teils in neuer Reihenfolge auf ihre Plätze', () => {
    expect(mergeSubsetOrder(['a', 'b', 'c', 'd', 'e'], ['e', 'a', 'c'])).toEqual([
      'e',
      'b',
      'a',
      'd',
      'c',
    ]);
  });

  it('lässt Stücke außerhalb des Teils stehen', () => {
    expect(mergeSubsetOrder(['a', 'b', 'c'], ['c', 'a'])).toEqual(['c', 'b', 'a']);
  });
});

describe('sliceIndexAt', () => {
  it('liefert bei vier Stücken das Stück in der Richtung der Maus', () => {
    expect(sliceIndexAt(10, -100, 4)).toBe(0); // oben, leicht rechts
    expect(sliceIndexAt(100, 10, 4)).toBe(1); // rechts
    expect(sliceIndexAt(-10, 100, 4)).toBe(2); // unten
    expect(sliceIndexAt(-100, -10, 4)).toBe(3); // links
  });

  it('bleibt knapp links von oben beim letzten Stück', () => {
    expect(sliceIndexAt(-1, -100, 4)).toBe(3);
  });
});
