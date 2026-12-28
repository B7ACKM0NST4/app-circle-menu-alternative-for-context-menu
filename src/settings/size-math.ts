// Größe der inneren Torte bei 100 % in Pixeln (siehe PieMenu.css).
export const BASE_PIE_SIZE = 260;

export const MENU_SIZE_RANGE = { min: 50, max: 160 } as const;
export const LABEL_SIZE_RANGE = { min: 80, max: 200 } as const;
export const ICON_SIZE_RANGE = { min: 60, max: 250 } as const;

// Unter 20 % wäre die Torte kaum noch zu sehen.
export const OPACITY_RANGE = { min: 20, max: 100 } as const;
// Tempo der Animation in Prozent: 10 ist zehnmal so langsam, 500 fünfmal so schnell wie der Standard.
export const SPEED_RANGE = { min: 10, max: 500 } as const;

export function clampPercent(value: number, range: { min: number; max: number }): number {
  if (!Number.isFinite(value)) return 100;
  return Math.min(range.max, Math.max(range.min, Math.round(value)));
}

/**
 * Faktoren für die Torte und für die Beschriftung. Folgt die Torte der Schrift, wächst sie mit der
 * Schriftgröße; die Beschriftung wächst dann schon mit der Torte und wird nicht doppelt vergrößert.
 */
export function effectiveScales(
  size: number,
  labelSize: number,
  followsLabel: boolean,
): { pie: number; label: number } {
  if (!followsLabel) return { pie: size / 100, label: labelSize / 100 };
  return { pie: (size / 100) * (labelSize / 100), label: 1 };
}

/**
 * Menügröße in Prozent, wenn jemand eine Ecke der Vorschau bis zum Punkt zieht. Die Torte wächst
 * von der Mitte aus gleichmäßig, darum zählt der größere der beiden Abstände zur Mitte.
 */
export function percentFromDrag(offsetX: number, offsetY: number): number {
  const half = Math.max(Math.abs(offsetX), Math.abs(offsetY));
  return clampPercent(((half * 2) / BASE_PIE_SIZE) * 100, MENU_SIZE_RANGE);
}
