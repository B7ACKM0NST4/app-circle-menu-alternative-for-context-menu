import type { FavoriteApp, InstalledApp } from './settings-api.ts';

// Lang genug für jeden sinnvollen Namen, kurz genug für den Kreis der Torte.
export const MAX_CATEGORY_NAME = 30;

/** Nimmt ein Programm in die Favoriten auf; ein zweites Mal derselbe Pfad ändert nichts. */
export function addFavorite(
  apps: readonly FavoriteApp[],
  app: InstalledApp,
): readonly FavoriteApp[] {
  if (apps.some((favorite) => favorite.path === app.path)) return apps;
  return [...apps, { name: app.name, path: app.path, categories: [], showOutside: true }];
}

export function removeFavorite(apps: readonly FavoriteApp[], path: string): readonly FavoriteApp[] {
  return apps.filter((favorite) => favorite.path !== path);
}

/** Legt eine Kategorie an; leere, zu lange oder schon vorhandene Namen (ohne Groß/Klein) werden abgelehnt. */
export function addCategory(
  categories: readonly string[],
  input: string,
): readonly string[] | null {
  const name = input.trim();
  if (name === '' || name.length > MAX_CATEGORY_NAME) return null;
  const exists = categories.some((existing) => existing.toLowerCase() === name.toLowerCase());
  return exists ? null : [...categories, name];
}

/**
 * Benennt eine Kategorie um. Position, Programme und Farbe wandern mit. Abgelehnt wird ein leerer,
 * zu langer oder schon vergebener Name (nur Groß/Klein ändern ist erlaubt).
 */
export function renameCategory(
  categories: readonly string[],
  apps: readonly FavoriteApp[],
  colors: Readonly<Record<string, string>>,
  from: string,
  input: string,
): {
  categories: readonly string[];
  apps: readonly FavoriteApp[];
  colors: Record<string, string>;
} | null {
  const name = input.trim();
  if (name === '' || name.length > MAX_CATEGORY_NAME) return null;
  const taken = categories.some(
    (existing) => existing !== from && existing.toLowerCase() === name.toLowerCase(),
  );
  if (taken) return null;
  const swap = (existing: string) => (existing === from ? name : existing);
  return {
    categories: categories.map(swap),
    apps: apps.map((app) => ({ ...app, categories: app.categories.map(swap) })),
    colors: Object.fromEntries(Object.entries(colors).map(([key, value]) => [swap(key), value])),
  };
}

/** Entfernt die Kategorie auch bei allen Programmen; ein Programm ohne Kategorie steht wieder außen. */
export function removeCategory(
  categories: readonly string[],
  apps: readonly FavoriteApp[],
  name: string,
): { categories: readonly string[]; apps: readonly FavoriteApp[] } {
  return {
    categories: categories.filter((existing) => existing !== name),
    apps: apps.map((app) =>
      withOutsideFallback({
        ...app,
        categories: app.categories.filter((existing) => existing !== name),
      }),
    ),
  };
}

export function setAppCategory(
  apps: readonly FavoriteApp[],
  path: string,
  category: string,
  inCategory: boolean,
): readonly FavoriteApp[] {
  return apps.map((app) => {
    if (app.path !== path) return app;
    const others = app.categories.filter((existing) => existing !== category);
    return { ...app, categories: inCategory ? [...others, category] : others };
  });
}

export function setShowOutside(
  apps: readonly FavoriteApp[],
  path: string,
  showOutside: boolean,
): readonly FavoriteApp[] {
  return apps.map((app) => (app.path === path ? { ...app, showOutside } : app));
}

export function toggleShowText(apps: readonly FavoriteApp[], path: string): readonly FavoriteApp[] {
  return apps.map((app) =>
    app.path === path ? { ...app, showText: app.showText === false } : app,
  );
}

/** Schaltet den Text bei allen Programmen auf einmal; danach lässt er sich je Programm ändern. */
export function setAllShowText(
  apps: readonly FavoriteApp[],
  showText: boolean,
): readonly FavoriteApp[] {
  return apps.map((app) => ({ ...app, showText }));
}

// Ein Programm ohne Kategorie steht immer im äußeren Standardkreis, sonst wäre es nirgends zu finden.
function withOutsideFallback(app: FavoriteApp): FavoriteApp {
  return app.categories.length === 0 ? { ...app, showOutside: true } : app;
}

/** Ein Kreis der Torte: eine Kategorie oder, bei `null`, der äußere Standardkreis. */
export type Box = string | null;

export function isInBox(app: FavoriteApp, box: Box): boolean {
  return box === null
    ? app.showOutside || app.categories.length === 0
    : app.categories.includes(box);
}

export function appsInBox(apps: readonly FavoriteApp[], box: Box): readonly FavoriteApp[] {
  return apps.filter((app) => isInBox(app, box));
}

/**
 * Schiebt ein Programm im Kreis um eine Stelle nach vorn (-1) oder hinten (1), indem es den Platz
 * mit seinem Nachbarn im selben Kreis tauscht. Die Reihenfolge anderer Kreise bleibt, wie sie ist.
 */
export function moveWithinBox(
  apps: readonly FavoriteApp[],
  path: string,
  box: Box,
  step: -1 | 1,
): readonly FavoriteApp[] {
  const slots = apps.flatMap((app, index) => (isInBox(app, box) ? [index] : []));
  const at = slots.findIndex((index) => apps[index]?.path === path);
  const from = slots[at];
  const to = slots[at + step];
  if (at < 0 || from === undefined || to === undefined) return apps;
  const next = [...apps];
  [next[from], next[to]] = [apps[to] as FavoriteApp, apps[from] as FavoriteApp];
  return next;
}

/**
 * Setzt ein Programm im Kreis an die Stelle eines anderen Programms desselben Kreises, wie beim
 * Ziehen auf einen Eintrag: Die Programme dazwischen rücken eine Stelle auf.
 */
export function reorderWithinBox(
  apps: readonly FavoriteApp[],
  path: string,
  box: Box,
  targetPath: string,
): readonly FavoriteApp[] {
  const inBox = appsInBox(apps, box).map((app) => app.path);
  const from = inBox.indexOf(path);
  const to = inBox.indexOf(targetPath);
  if (from < 0 || to < 0 || from === to) return apps;
  const step = to > from ? 1 : -1;
  let next = apps;
  for (let moved = 0; moved < Math.abs(to - from); moved += 1) {
    next = moveWithinBox(next, path, box, step);
  }
  return next;
}

/** Stellt ein Programm zusätzlich in den Kreis; es bleibt in allen anderen, in denen es steht. */
export function addToBox(
  apps: readonly FavoriteApp[],
  path: string,
  box: Box,
): readonly FavoriteApp[] {
  return box === null ? setShowOutside(apps, path, true) : setAppCategory(apps, path, box, true);
}

/** Nimmt es aus dem Kreis; steht es sonst nirgends, bleibt es im äußeren Standardkreis. */
export function removeFromBox(
  apps: readonly FavoriteApp[],
  path: string,
  box: Box,
): readonly FavoriteApp[] {
  const next =
    box === null ? setShowOutside(apps, path, false) : setAppCategory(apps, path, box, false);
  return next.map((app) => (app.path === path ? withOutsideFallback(app) : app));
}

/** Verschiebt es von einem Kreis in einen anderen; erst hinzufügen, dann wegnehmen. */
export function moveToBox(
  apps: readonly FavoriteApp[],
  path: string,
  from: Box,
  to: Box,
): readonly FavoriteApp[] {
  if (from === to) return apps;
  return removeFromBox(addToBox(apps, path, to), path, from);
}
