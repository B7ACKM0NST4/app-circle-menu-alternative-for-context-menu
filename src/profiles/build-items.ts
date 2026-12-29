import { ACTION_ICONS } from '../pie-menu/action-icons.tsx';
import type { PieMenuItem } from '../pie-menu/PieMenu.tsx';

function iconFor(id: string) {
  return ACTION_ICONS[id]?.() ?? null;
}

export type WindowKind = 'explorer' | 'desktop' | 'other';

// Was Rust beim Öffnen über die Stelle unter der Maus meldet.
export interface MenuContext {
  readonly context: WindowKind;
  // Adressleiste oder Textfeld statt Dateien; fehlt es, sind Dateien gemeint.
  readonly spot?: 'files' | 'address' | 'text';
  readonly hasItem: boolean;
  readonly canPaste: boolean;
  // Der Desktop von KDE kennt „Rückgängig“, aber kein „Wiederholen“.
  readonly canRedo: boolean;
  // Bei „Rechtsklick ersetzen“ gibt es das originale Windows-Menü nicht mehr.
  readonly nativeMenu: boolean;
}

// Ein Dateityp, den Windows unter „Neu“ anbietet; kommt aus der Registry (newtypes.rs).
export interface NewType {
  readonly extension: string;
  readonly name: string;
}

// Muss zu `shortcut` in actions.rs passen.
export type PieAction =
  | 'open'
  | 'copy'
  | 'cut'
  | 'paste'
  | 'rename'
  | 'delete'
  | 'properties'
  | 'newFolder'
  | 'newText'
  | 'undo'
  | 'redo'
  | 'refresh'
  | 'settings'
  | 'more'
  | 'copyAddress'
  | 'pasteAddress'
  // Ein Dateityp aus der Registry unter „Neu“, z. B. „newFile:.docx“.
  | `newFile:${string}`;

// Alle Stücke, die es geben kann, in der Standardreihenfolge. „new“ ist das Stück mit Unterpunkten.
export const DEFAULT_ORDER: readonly string[] = [
  'open',
  'new',
  'copy',
  'cut',
  'paste',
  'rename',
  'delete',
  'undo',
  'redo',
  'refresh',
  'properties',
  'settings',
  'more',
];

type Translate = (key: string) => string;

/** Baut die Stücke je nach Fenster unter der Maus; „Mehr …“ öffnet immer das Windows-Menü. */
export function buildItems(
  menu: MenuContext,
  t: Translate,
  run: (action: PieAction) => void,
  order: readonly string[] = DEFAULT_ORDER,
  showSettings = false,
  showMore = true,
  newTypes: readonly NewType[] = [],
): PieMenuItem[] {
  const action = (id: PieAction, disabled = false): PieMenuItem => ({
    id,
    label: t(`desktop.menu.${id}`),
    icon: iconFor(id),
    disabled,
    onSelect: () => {
      run(id);
    },
  });
  const newTypeItem = (type: NewType): PieMenuItem => ({
    id: `newFile:${type.extension}`,
    label: type.name,
    icon: iconFor('newText'),
    onSelect: () => {
      run(`newFile:${type.extension}`);
    },
  });
  // „Einstellungen“ gehört zum Programm selbst und passt deshalb in jedes Fenster.
  const more = [
    ...(showSettings ? [action('settings')] : []),
    // „Mehr …“ lässt sich abschalten. Bei ersetztem Rechtsklick bleibt es auf Desktop und im
    // Explorer der Weg zum originalen Windows-Menü.
    ...((menu.nativeMenu || menu.context !== 'other') && showMore ? [action('more')] : []),
  ];

  // In der Adressleiste geht es um den Pfad des Ordners, nicht um Dateien.
  if (menu.spot === 'address') {
    const address = (id: 'copy' | 'paste', sends: PieAction): PieMenuItem => ({
      ...action(id),
      onSelect: () => {
        run(sends);
      },
    });
    return sortItems(
      [address('copy', 'copyAddress'), address('paste', 'pasteAddress'), ...more],
      order,
    );
  }

  if (menu.context === 'other' || menu.spot === 'text') {
    return sortItems(
      [action('copy'), action('cut'), action('paste'), action('undo'), action('redo'), ...more],
      order,
    );
  }
  if (menu.hasItem) {
    return sortItems(
      [
        action('open'),
        action('copy'),
        action('cut'),
        action('rename'),
        action('delete'),
        action('properties'),
        ...more,
      ],
      order,
    );
  }
  // Auf freier Fläche gibt es nichts zu öffnen oder zu löschen.
  return sortItems(
    [
      {
        id: 'new',
        label: t('desktop.menu.new'),
        icon: iconFor('new'),
        children: [action('newFolder'), action('newText'), ...newTypes.map(newTypeItem)],
      },
      action('paste', !menu.canPaste),
      action('undo'),
      ...(menu.canRedo ? [action('redo')] : []),
      action('refresh'),
      ...more,
    ],
    order,
  );
}

/** Ordnet die Stücke nach der Wunschreihenfolge; unbekannte Stücke kommen ans Ende. */
export function sortItems(items: PieMenuItem[], order: readonly string[]): PieMenuItem[] {
  const rank = (id: string) => {
    const index = order.indexOf(id);
    return index === -1 ? order.length : index;
  };
  return [...items].sort((a, b) => rank(a.id) - rank(b.id));
}

/** Die vollständige Reihenfolge für die Einstellungen: gespeicherte zuerst, dann der Rest. */
export function completeOrder(saved: readonly string[]): readonly string[] {
  const known = saved.filter((id) => DEFAULT_ORDER.includes(id));
  // Ältere Reihenfolgen kennen „Wiederholen“ nicht; es gehört hinter „Rückgängig“.
  const undo = known.indexOf('undo');
  if (undo !== -1 && !known.includes('redo')) known.splice(undo + 1, 0, 'redo');
  return [...known, ...DEFAULT_ORDER.filter((id) => !known.includes(id))];
}

/** Verschiebt ein Stück um eine Stelle nach oben (-1) oder unten (+1). */
export function moveInOrder(order: readonly string[], id: string, step: -1 | 1): readonly string[] {
  const from = order.indexOf(id);
  const to = from + step;
  if (from === -1 || to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[from], next[to]] = [next[to] as string, next[from] as string];
  return next;
}
