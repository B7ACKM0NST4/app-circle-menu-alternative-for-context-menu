// Was ein Plugin der Torte liefern darf: reine Daten, nie Programmtext. Alles wird hier geprüft,
// bevor es gezeichnet wird; unbekannte Felder fallen weg.
import type { RingLook } from '../pie-menu/PieMenu.tsx';
import { isHexColor } from '../settings/category-colors.ts';
import { RING_TEXTS } from '../settings/settings-api.ts';
import { clampPercent, ICON_SIZE_RANGE } from '../settings/size-math.ts';

export interface ModelItem {
  readonly id: string;
  readonly label: string;
  // Verknüpfung aus dem Startmenü; ohne Pfad ist der Button eine Kategorie.
  readonly path?: string | undefined;
  readonly color?: string | undefined;
  readonly hideLabel?: boolean | undefined;
  readonly children?: readonly ModelItem[] | undefined;
}

export interface MenuModel {
  readonly apps: readonly ModelItem[];
  readonly root?: readonly ModelItem[] | undefined;
  readonly nav: 'center' | 'circle';
  readonly icons: boolean;
  // Eigenes Aussehen des zweiten Rings mit den Programmen; ohne Wert gilt „Aussehen“.
  readonly ringLook?: RingLook | undefined;
  // Eigene Symbolgröße für die Programme in Prozent; ohne Wert gilt die aus „Aussehen“.
  readonly iconSize?: number | undefined;
}

const MAX_ITEMS = 200;
const MAX_LABEL = 120;
const MAX_PATH = 500;
const TEXT_SIZE_RANGE = { min: 7, max: 18 };

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw => typeof value === 'object' && value !== null;

// Netzwerkpfade sind ausgeschlossen: Schon das Lesen eines Symbols würde sich dort anmelden.
const WINDOWS_SHORTCUT = /^[a-z]:\\.*\.lnk$/i;
const LINUX_SHORTCUT = /^\/[^/].*\.desktop$/;

function isShortcut(path: unknown): path is string {
  return (
    typeof path === 'string' &&
    path.length <= MAX_PATH &&
    (WINDOWS_SHORTCUT.test(path) || LINUX_SHORTCUT.test(path))
  );
}

function parseItems(value: unknown, depth: number): ModelItem[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_ITEMS).flatMap((entry: unknown) => {
    if (!isRecord(entry)) return [];
    const { id, label, path, color, hideLabel, children } = entry;
    if (typeof id !== 'string' || typeof label !== 'string') return [];
    // Kategorien gibt es nur im inneren Kreis; tiefer als zwei Kreise geht es nicht.
    const isCategory = depth === 0 && Array.isArray(children);
    if (!isCategory && !isShortcut(path)) return [];
    return [
      {
        id: id.slice(0, MAX_PATH),
        label: label.slice(0, MAX_LABEL),
        path: isCategory ? undefined : (path as string),
        color: typeof color === 'string' && isHexColor(color) ? color : undefined,
        hideLabel: hideLabel === true,
        children: isCategory ? parseItems(children, depth + 1) : undefined,
      },
    ];
  });
}

function parseRingLook(value: unknown): RingLook | undefined {
  if (!isRecord(value)) return undefined;
  const ringText = RING_TEXTS.find((kind) => kind === value.ringText);
  if (ringText === undefined) return undefined;
  const { ringTextSize, textColor } = value;
  return {
    ringText,
    ringTextSize:
      typeof ringTextSize === 'number' ? clampPercent(ringTextSize, TEXT_SIZE_RANGE) : 11,
    ringTextFit: value.ringTextFit === true,
    textColor: typeof textColor === 'string' && isHexColor(textColor) ? textColor : '',
    textOutline: value.textOutline !== false,
  };
}

export function parseMenuModel(value: unknown): MenuModel | null {
  if (!isRecord(value)) return null;
  const root = parseItems(value.root, 1);
  return {
    apps: parseItems(value.apps, 0),
    root: root.length === 0 ? undefined : root,
    nav: value.nav === 'circle' ? 'circle' : 'center',
    icons: value.icons === true,
    ringLook: parseRingLook(value.ringLook),
    iconSize:
      typeof value.iconSize === 'number'
        ? clampPercent(value.iconSize, ICON_SIZE_RANGE)
        : undefined,
  };
}

/** Alle Programmpfade, für die Symbole gebraucht werden. */
export function modelPaths(model: MenuModel): string[] {
  const all = [...model.apps, ...(model.root ?? [])];
  const nested = all.flatMap((item) => [item, ...(item.children ?? [])]);
  return [...new Set(nested.flatMap((item) => (item.path === undefined ? [] : [item.path])))];
}
