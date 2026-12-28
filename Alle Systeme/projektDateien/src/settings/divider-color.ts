import { isHexColor } from './category-colors.ts';
import type { Settings } from './settings-api.ts';

type DividerSettings = Pick<Settings, 'sliceDividerColorMode' | 'sliceDividerColor'>;

/**
 * Die Farbe der Trennstriche als CSS-Wert: die Akzentfarbe des Themes, die eigene Farbe oder
 * nichts (durchsichtig). Eine ungültige eigene Farbe gelangt nie ins CSS.
 */
export function dividerColorOf(settings: DividerSettings | null | undefined): string | undefined {
  if (settings === null || settings === undefined) return undefined;
  if (settings.sliceDividerColorMode === 'theme') return 'var(--color-accent)';
  if (settings.sliceDividerColorMode === 'custom' && isHexColor(settings.sliceDividerColor)) {
    return settings.sliceDividerColor;
  }
  return undefined;
}
