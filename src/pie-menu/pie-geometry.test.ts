import { describe, expect, it } from 'vitest';
import {
  arcReach,
  circleReach,
  fitLabel,
  fitPieCenter,
  ringArc,
  sliceMidDeg,
} from './pie-geometry.ts';

const view = { x: 1200, y: 800 };

describe('pie geometry', () => {
  it('puts the middle of each slice evenly around the circle', () => {
    expect([0, 1, 2, 3].map((index) => sliceMidDeg(index, 4))).toEqual([45, 135, 225, 315]);
  });

  it('leaves short labels alone and moves long ones into their slice', () => {
    expect(fitLabel('Neu', 2, 7)).toEqual({ shift: 0, scale: 1 });
    const { shift, scale } = fitLabel('Ausschneiden', 2, 7);
    expect(shift).toBeGreaterThan(0);
    expect(scale).toBeGreaterThanOrEqual(0.8);
  });

  it('keeps the pie fully inside the window', () => {
    expect(fitPieCenter({ x: 5, y: 790 }, circleReach(130), view)).toEqual({ x: 130, y: 670 });
    expect(fitPieCenter({ x: 1199, y: 0 }, circleReach(130), view)).toEqual({ x: 1070, y: 130 });
  });

  it('stays exactly at the mouse as long as the pie fits', () => {
    const at = { x: 131, y: 669 };
    expect(fitPieCenter(at, circleReach(130), view)).toEqual(at);
  });

  it('needs room for an outer arc only on its own side', () => {
    const right = arcReach(60, 120, 210);
    expect(right.right).toBeCloseTo(210);
    expect(right.left).toBe(0);
    expect(right.top).toBeCloseTo(105);
    const whole = arcReach(-20, 340, 210);
    expect([whole.left, whole.right, whole.top, whole.bottom].map(Math.round)).toEqual([
      210, 210, 210, 210,
    ]);
  });

  it('lays few outer slices as a narrow arc in front of their slice', () => {
    expect(ringArc(2, 90)).toEqual({ startDeg: 30, sliceDeg: 60 });
  });

  it('spreads many outer slices around the whole circle', () => {
    expect(ringArc(9, 45).sliceDeg).toBe(40);
  });
});
