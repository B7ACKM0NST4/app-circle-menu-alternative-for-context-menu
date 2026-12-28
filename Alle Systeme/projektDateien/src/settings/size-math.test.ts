import { describe, expect, it } from 'vitest';
import { clampPercent, LABEL_SIZE_RANGE, MENU_SIZE_RANGE, percentFromDrag } from './size-math.ts';

describe('clampPercent', () => {
  it('keeps values inside the range and rounds them', () => {
    expect(clampPercent(120.4, MENU_SIZE_RANGE)).toBe(120);
    expect(clampPercent(10, MENU_SIZE_RANGE)).toBe(50);
    expect(clampPercent(999, LABEL_SIZE_RANGE)).toBe(200);
  });

  it('falls back to 100 for invalid input', () => {
    expect(clampPercent(Number.NaN, MENU_SIZE_RANGE)).toBe(100);
  });
});

describe('percentFromDrag', () => {
  it('returns 100 % when the corner sits at the default half size', () => {
    expect(percentFromDrag(130, 130)).toBe(100);
  });

  it('uses the larger distance so the pie stays square', () => {
    expect(percentFromDrag(65, 130)).toBe(100);
    expect(percentFromDrag(-195, 40)).toBe(150);
  });

  it('stops at the limits', () => {
    expect(percentFromDrag(1, 1)).toBe(50);
    expect(percentFromDrag(900, 900)).toBe(160);
  });
});
