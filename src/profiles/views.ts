// Die Ansichten der Torte je nach Stelle unter der Maus; muss zu `buildItems` passen. „Einstellungen“
// und „Mehr …“ kommen in jeder Ansicht dazu, wenn sie eingeschaltet sind.
export const MENU_VIEWS = ['all', 'file', 'free', 'program'] as const;

export type MenuView = (typeof MENU_VIEWS)[number];

const SHARED = ['settings', 'more'] as const;

const VIEW_SLICES: Readonly<Record<Exclude<MenuView, 'all'>, readonly string[]>> = {
  file: ['open', 'copy', 'cut', 'rename', 'delete', 'properties', ...SHARED],
  free: ['new', 'paste', 'undo', 'redo', 'refresh', ...SHARED],
  program: ['copy', 'cut', 'paste', 'undo', 'redo', ...SHARED],
};

/** Die Stücke einer Ansicht; `null` bei „all“ heißt: alle. */
export function slicesOfView(view: MenuView): readonly string[] | null {
  return view === 'all' ? null : VIEW_SLICES[view];
}
