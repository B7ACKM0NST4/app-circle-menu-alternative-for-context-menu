/** Verschiebt ein Stück an eine bestimmte Stelle; die anderen rücken nach. */
export function moveToIndex(order: readonly string[], id: string, to: number): readonly string[] {
  const from = order.indexOf(id);
  if (from === -1 || to < 0 || to >= order.length || to === from) return order;
  const next = order.filter((entry) => entry !== id);
  next.splice(to, 0, id);
  return next;
}

/**
 * Übernimmt eine neue Reihenfolge nur für einen Teil der Stücke. Die Stücke des Teils behalten ihre
 * Plätze in der ganzen Liste, werden dort aber in der neuen Reihenfolge eingesetzt; alle anderen
 * Stücke bleiben, wo sie sind.
 */
export function mergeSubsetOrder(
  full: readonly string[],
  subset: readonly string[],
): readonly string[] {
  const queue = [...subset];
  return full.map((id) => (subset.includes(id) ? (queue.shift() ?? id) : id));
}

/**
 * Welches Stück liegt in dieser Richtung von der Mitte? Der Versatz ist die Mausposition minus
 * Mitte; 0° ist oben, es zählt im Uhrzeigersinn, wie bei den Stücken der Torte.
 */
export function sliceIndexAt(offsetX: number, offsetY: number, count: number): number {
  const degrees = ((Math.atan2(offsetX, -offsetY) * 180) / Math.PI + 360) % 360;
  return Math.min(count - 1, Math.floor(degrees / (360 / count)));
}
