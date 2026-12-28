// Kleine Lücke zwischen zwei Tortenstücken, in Grad.
const GAP_DEG = 1.5;
// Außerhalb des Kreises (Radius 50 %), damit der runde Rand das Stück auf den Kreis zuschneidet.
const BEYOND_EDGE = 71;

// Feste Punktzahl je Stück (aus dem ungekürzten Winkel), damit der Browser zwischen dem Zuschnitt
// mit und ohne Lücke gleiten kann.
function stepsFor(startDeg: number, endDeg: number): number {
  return Math.max(1, Math.ceil(Math.abs(endDeg - startDeg) / 10));
}

function arcPoints(from: number, to: number, radius: number, steps: number): string[] {
  const points: string[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const angle = ((from + ((to - from) * step) / steps) * Math.PI) / 180;
    const x = 50 + Math.sin(angle) * radius;
    const y = 50 - Math.cos(angle) * radius;
    points.push(`${x.toFixed(2)}% ${y.toFixed(2)}%`);
  }
  return points;
}

/**
 * Clip-Path eines Tortenstücks vom Start- zum Endwinkel (0° = oben, im Uhrzeigersinn). Die
 * Punkte liegen außerhalb des Kreises; der runde Rand schneidet das Stück auf den Kreis zu.
 * Geteilt von der Vorschlagsseite „Torten-Menü“ und dem Desktop-Kontextmenü. gapDeg 0 ergibt
 * eine geschlossene Torte ohne Lücken.
 */
export function wedgePath(startDeg: number, endDeg: number, gapDeg = GAP_DEG): string {
  const from = startDeg + gapDeg / 2;
  const to = endDeg - gapDeg / 2;
  const arc = arcPoints(from, to, BEYOND_EDGE, stepsFor(startDeg, endDeg));
  return `polygon(${['50% 50%', ...arc].join(', ')})`;
}

/**
 * Clip-Path eines Stücks im Außenring: wie wedgePath, aber innen ausgespart. Die Aussparung ist
 * Teil des Zuschnitts, damit auch die Klickfläche dort endet und die innere Torte frei bleibt.
 * innerRadius in Prozent der Kantenlänge (50 = Rand).
 */
export function ringSegmentPath(startDeg: number, endDeg: number, innerRadius: number): string {
  const from = startDeg + GAP_DEG / 2;
  const to = endDeg - GAP_DEG / 2;
  const steps = stepsFor(startDeg, endDeg);
  const points = [
    ...arcPoints(from, to, BEYOND_EDGE, steps),
    // Den inneren Rand sieht man, anders als den äußeren: Er braucht feine Schritte, sonst wirkt er eckig.
    ...arcPoints(to, from, innerRadius, steps * 5),
  ];
  return `polygon(${points.join(', ')})`;
}
