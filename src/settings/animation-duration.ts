import type { PieAnimation } from '../pie-menu/PieMenu.tsx';
import { SPEED_RANGE } from './size-math.ts';

// So lange braucht ein Feld beim Standardtempo, in Millisekunden (siehe PieMenu.css).
const BASE_MS: Record<Exclude<PieAnimation, 'none'>, number> = {
  sweep: 400,
  pop: 300,
  fade: 700,
  spin: 550,
  zoom: 400,
  drop: 450,
  bounce: 600,
  wave: 500,
};

// Elf Rastpunkte mit zehn gleichen Abständen, von 150 ms bis drei Sekunden je Feld.
export const DURATION_STOPS: readonly number[] = Array.from(
  { length: 11 },
  (_, i) => 150 + i * 285,
);

type Animated = keyof typeof BASE_MS;

/** Gespeichert bleibt das Tempo in Prozent; angezeigt wird die Dauer. */
export function durationOf(animation: Animated, speed: number): number {
  return Math.round((BASE_MS[animation] * 100) / speed);
}

export function speedForDuration(animation: Animated, ms: number): number {
  // Drei Nachkommastellen: Gröber träfe man bei langsamen Animationen die Millisekunde nicht.
  const speed = Math.round((BASE_MS[animation] * 100_000) / ms) / 1000;
  return Math.min(SPEED_RANGE.max, Math.max(SPEED_RANGE.min, speed));
}
