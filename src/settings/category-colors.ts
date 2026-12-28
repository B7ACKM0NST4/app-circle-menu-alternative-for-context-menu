const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** Ist das ein Farbwert der Form #rrggbb? Nur solche Werte gelangen ins CSS. */
export function isHexColor(value: string): boolean {
  return HEX_COLOR.test(value);
}

/** Die Farbe, wenn sie gültig ist; sonst nichts, damit nie ein fremder Wert ins CSS gelangt. */
export function validColor(value: string | undefined): string | undefined {
  return value !== undefined && isHexColor(value) ? value : undefined;
}

/** Gibt einer Kategorie eine Farbe; ungültige Werte ändern nichts. */
export function setCategoryColor(
  colors: Readonly<Record<string, string>>,
  category: string,
  color: string,
): Readonly<Record<string, string>> {
  if (!isHexColor(color)) return colors;
  return { ...colors, [category]: color.toLowerCase() };
}

/** Nimmt einer Kategorie die eigene Farbe wieder weg; sie zeigt dann die Standardfarbe. */
export function clearCategoryColor(
  colors: Readonly<Record<string, string>>,
  category: string,
): Record<string, string> {
  return Object.fromEntries(Object.entries(colors).filter(([name]) => name !== category));
}

/**
 * Die Farben, die gerade für Kategorien gelten, ohne Doppelte. Es wird nichts extra gemerkt:
 * Wer die Farbe einer Kategorie ändert oder die Kategorie löscht, nimmt sie damit auch aus der Auswahl.
 */
export function colorsInUse(colors: Readonly<Record<string, string>>): string[] {
  return [...new Set(Object.values(colors).filter(isHexColor))];
}
