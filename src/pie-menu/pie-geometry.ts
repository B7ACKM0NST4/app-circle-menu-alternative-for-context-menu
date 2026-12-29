import type { CSSProperties } from 'react';
import { ringSegmentPath, wedgePath } from './wedge-path.ts';

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

// Durchmesser der inneren Torte und des Außenrings in Pixeln; passt zu PieMenu.css.
export const MAIN_PIE_SIZE = 260;
// Radius des Knopfs in der Mitte.
export const MAIN_PIE_CORE = 68;
export const OUTER_RING_SIZE = 420;
// Abstand zwischen innerer Torte und Außenring.
const RING_GAP = 8;
// Innenrand des Außenrings in Prozent seiner Kantenlänge, für den Zuschnitt.
const RING_INNER_RADIUS = ((MAIN_PIE_SIZE / 2 + RING_GAP) / OUTER_RING_SIZE) * 100;
export const THIRD_RING_SIZE = 580;
// Breiter wird ein Stück im Außenring nie, damit „Erzeugen“ mit zwei Stücken keine halben Kreise
// zeigt, sondern einen Bogen vor seinem Stück.
const MAX_RING_SLICE_DEG = 60;

// Breite des Trennstrichs in Pixeln: so viel Spielraum gibt es in den Einstellungen.
export const DIVIDER_WIDTH_MIN = 1;
export const DIVIDER_WIDTH_MAX = 12;

/** Lücke zwischen zwei Stücken in Grad, die am äußeren Rand der Torte genau die Strichbreite misst. */
export function dividerGapDeg(widthPx: number): number {
  return ((widthPx / (MAIN_PIE_SIZE / 2)) * 180) / Math.PI;
}

/** Mitte eines Tortenstücks in Grad (0° = oben, im Uhrzeigersinn). */
export function sliceMidDeg(index: number, count: number): number {
  return (360 / count) * (index + 0.5);
}

/**
 * Zuschnitt und Lage eines Stücks als CSS-Variablen, damit die Lage in CSS bleibt. Die Torte ist
 * geschlossen; erst das Stück unter der Maus bekommt Lücken zu den Nachbarn (Wunsch 2026-12-14).
 */
export function sliceStyle(index: number, count: number, gapDeg?: number): CSSProperties {
  const size = 360 / count;
  const start = index * size;
  return {
    '--clip': wedgePath(start, start + size, 0),
    '--clip-apart': wedgePath(start, start + size, gapDeg),
    '--mid': `${String(sliceMidDeg(index, count))}deg`,
    '--i': index,
  } as CSSProperties;
}

/** Maße eines Außenrings: Innenrand in Prozent der Kantenlänge und größte Breite eines Stücks. */
export interface RingShape {
  readonly innerRadius: number;
  readonly maxSliceDeg: number;
}

export const SECOND_RING: RingShape = {
  innerRadius: RING_INNER_RADIUS,
  maxSliceDeg: MAX_RING_SLICE_DEG,
};

// Weiter außen ist der Bogen länger, darum reicht für dieselbe Breite ein kleinerer Winkel.
export const THIRD_RING: RingShape = {
  innerRadius: ((OUTER_RING_SIZE / 2 + RING_GAP) / THIRD_RING_SIZE) * 100,
  maxSliceDeg: 30,
};

/** Start und Breite des Bogens im Außenring, mittig vor dem Stück, aus dem er herauswächst. */
export function ringArc(count: number, aroundDeg: number, shape: RingShape = SECOND_RING) {
  const sliceDeg = Math.min(360 / count, shape.maxSliceDeg);
  return { startDeg: aroundDeg - (sliceDeg * count) / 2, sliceDeg };
}

/** Zuschnitt und Lage eines Stücks im Außenring. */
export function ringSliceStyle(
  index: number,
  count: number,
  aroundDeg: number,
  shape: RingShape = SECOND_RING,
): CSSProperties {
  const { startDeg, sliceDeg } = ringArc(count, aroundDeg, shape);
  const from = startDeg + index * sliceDeg;
  return {
    clipPath: ringSegmentPath(from, from + sliceDeg, shape.innerRadius),
    '--mid': `${String(from + sliceDeg / 2)}deg`,
    '--i': index,
  } as CSSProperties;
}

// So weit rücken die Außenringe ab, wenn der Text außen läuft: Er steht dann im Zwischenraum.
export const ARC_TEXT_GAP = 24;

// Zusätzlicher Platz rund um den Außenring für den Bogentext.
export const ARC_TEXT_MARGIN = 44;

// Außerhalb eines Kreises biegt sich der Text stärker als der Kreis selbst (1 wäre genauso stark).
export const OUTSIDE_BEND = 0.65;

/**
 * Der Bogen, an dem der Text eines Außenring-Stücks entlangläuft, als SVG-Pfad um die Mitte des
 * Rings (0/0). Oben läuft der Text im Uhrzeigersinn außen am Ring; unten würde er auf dem Kopf
 * stehen, dort läuft er gegen den Uhrzeigersinn, mit der Grundlinie weiter außen.
 */
export function arcTextPath(midDeg: number, topBaseline: number, bend = 1): string {
  const mid = ((midDeg % 360) + 360) % 360;
  const bottom = mid > 90 && mid < 270;
  // Unten ragt die Schrift nach innen; die Grundlinie liegt um die Schrifthöhe weiter außen.
  const apex = topBaseline + (bottom ? 10 : 0);
  // Ein kleinerer Radius biegt stärker; sein Mittelpunkt rückt so, dass der Scheitel bleibt.
  const radius = apex * bend;
  const shift = apex - radius;
  const half = 38 / bend;
  const from = bottom ? mid + half : mid - half;
  const to = bottom ? mid - half : mid + half;
  const point = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    const middle = (mid * Math.PI) / 180;
    const x = shift * Math.sin(middle) + radius * Math.sin(rad);
    const y = -shift * Math.cos(middle) - radius * Math.cos(rad);
    return `${x.toFixed(2)} ${y.toFixed(2)}`;
  };
  return `M ${point(from)} A ${String(radius)} ${String(radius)} 0 0 ${bottom ? '0' : '1'} ${point(to)}`;
}

// Schriftgröße, bei der der Name auf den Bogen des Buttons passt: Bogenlänge geteilt durch die
// Zeichenzahl, mit einer Breite von etwa 0,6 Schrifthöhen je Zeichen (fette Schrift).
export function fitFontSize(label: string, radius: number, sliceDeg: number): number {
  const arcLength = ((radius * sliceDeg * Math.PI) / 180) * 0.9;
  const size = arcLength / (Math.max(label.length, 1) * 0.6);
  return Math.round(Math.min(Math.max(size, 7), 16));
}

// Maße der inneren Torte aus PieMenu.css: Abstand des Inhalts von der Mitte, Schrift und Umbruch.
const LABEL_RADIUS = 86;
const LABEL_FONT = 11;
const LABEL_MAX_WIDTH = 84;
// Der Text steht unter dem Symbol, seine Mitte liegt darum tiefer als die des Inhalts.
const LABEL_DROP = 11.5;
const LABEL_EDGE = 3;
const LABEL_MAX_SHIFT = 16;
const LABEL_SMALLEST = 0.8;

/**
 * Seitliche Verschiebung und Verkleinerung, mit der ein Text samt Symbol ganz in seinem Feld liegt.
 * Nötig ist das für lange Wörter in schrägen Feldern: Dort ist das Feld auf Höhe der Schrift
 * schmaler, und der Zuschnitt würde einen Buchstaben abschneiden.
 */
export function fitLabel(label: string, index: number, count: number) {
  const unchanged = { shift: 0, scale: 1 };
  // Halbe Kreise und größer sind breit genug.
  if (count < 3) return unchanged;
  const mid = (sliceMidDeg(index, count) * Math.PI) / 180;
  const centerX = Math.sin(mid) * LABEL_RADIUS;
  const centerY = -Math.cos(mid) * LABEL_RADIUS + LABEL_DROP;
  const longest = Math.max(...label.split('\n').map((line) => line.length));
  const width = Math.min(longest * LABEL_FONT * 0.6, LABEL_MAX_WIDTH);

  const isInside = (x: number, y: number) => {
    const turn = Math.atan2(x, -y) - mid;
    const offset = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    const radius = Math.hypot(x, y);
    const toEdge = Math.sin(Math.PI / count - offset) * radius;
    return toEdge >= LABEL_EDGE && radius <= MAIN_PIE_SIZE / 2 - LABEL_EDGE;
  };
  const fits = (shift: number, scale: number) =>
    [-1, 1].every((side) =>
      [-1, 1].every((end) =>
        isInside(
          centerX + shift + (side * width * scale) / 2,
          centerY + (end * LABEL_FONT * scale) / 2,
        ),
      ),
    );

  for (let percent = 100; percent >= LABEL_SMALLEST * 100; percent -= 2) {
    for (let distance = 0; distance <= LABEL_MAX_SHIFT; distance += 1) {
      for (const shift of [distance, -distance]) {
        if (fits(shift, percent / 100)) return { shift, scale: percent / 100 };
      }
    }
  }
  return unchanged;
}

function clamp(value: number, lowest: number, highest: number): number {
  return Math.min(Math.max(value, lowest), Math.max(lowest, highest));
}

/** Wie weit etwas von der Mitte des Kreises aus in jede Richtung reicht, in Pixeln. */
export interface Reach {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export function circleReach(radius: number): Reach {
  return { left: radius, right: radius, top: radius, bottom: radius };
}

/** Ein Bogen braucht nur auf seiner Seite Platz, nicht rundherum. */
export function arcReach(fromDeg: number, toDeg: number, radius: number): Reach {
  const angles = [fromDeg, toDeg];
  // Am weitesten reicht ein Bogen dort, wo er genau nach oben, rechts, unten oder links zeigt.
  for (let deg = Math.ceil(fromDeg / 90) * 90; deg < toDeg; deg += 90) angles.push(deg);
  const x = angles.map((deg) => Math.sin((deg * Math.PI) / 180) * radius);
  const y = angles.map((deg) => -Math.cos((deg * Math.PI) / 180) * radius);
  return {
    left: Math.max(0, -Math.min(...x)),
    right: Math.max(0, ...x),
    top: Math.max(0, -Math.min(...y)),
    bottom: Math.max(0, ...y),
  };
}

export function widestReach(reaches: readonly Reach[]): Reach {
  const widest = (side: keyof Reach) => Math.max(0, ...reaches.map((reach) => reach[side]));
  return {
    left: widest('left'),
    right: widest('right'),
    top: widest('top'),
    bottom: widest('bottom'),
  };
}

/**
 * Die Mitte bleibt genau auf der Maus. Nur wenn der Kreis am Rand abgeschnitten würde, rückt er so weit
 * wie nötig zur Seite.
 */
export function fitPieCenter(at: ScreenPoint, reach: Reach, view: ScreenPoint): ScreenPoint {
  return {
    x: clamp(at.x, reach.left, view.x - reach.right),
    y: clamp(at.y, reach.top, view.y - reach.bottom),
  };
}
