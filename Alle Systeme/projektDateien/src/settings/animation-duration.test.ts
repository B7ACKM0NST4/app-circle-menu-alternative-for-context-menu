import { describe, expect, it } from 'vitest';
import { DURATION_STOPS, durationOf, speedForDuration } from './animation-duration.ts';

describe('animation duration', () => {
  it('shows the standard duration at the standard speed', () => {
    expect(durationOf('sweep', 100)).toBe(400);
    expect(durationOf('fade', 100)).toBe(700);
  });

  it('has eleven stops from 150 ms to three seconds', () => {
    expect(DURATION_STOPS).toHaveLength(11);
    expect(DURATION_STOPS[0]).toBe(150);
    expect(DURATION_STOPS.at(-1)).toBe(3000);
  });

  it('keeps every stop after saving it as a speed', () => {
    for (const animation of [
      'sweep',
      'pop',
      'fade',
      'spin',
      'zoom',
      'drop',
      'bounce',
      'wave',
    ] as const) {
      for (const ms of DURATION_STOPS) {
        expect(durationOf(animation, speedForDuration(animation, ms))).toBe(ms);
      }
    }
  });
});
