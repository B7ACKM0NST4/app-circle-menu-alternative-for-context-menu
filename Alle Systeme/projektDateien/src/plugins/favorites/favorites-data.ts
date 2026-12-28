import { favoritesLook } from '../../settings/ring-look.ts';
import type { Settings } from '../../settings/settings-api.ts';
import type { MenuModel, ModelItem } from '../menu-model.ts';

/** Alles, was das Plugin selbst speichert. */
export type FavoritesData = Pick<
  Settings,
  | 'favoritesEnabled'
  | 'favoritesCategoriesEnabled'
  | 'favoriteApps'
  | 'favoriteCategories'
  | 'favoriteCategoryColors'
  | 'favoritesNav'
  | 'favoritesMarkDuplicates'
  | 'favoriteIcons'
  | 'favoritesRingText'
  | 'favoritesRingLook'
  | 'ringText'
  | 'ringTextSize'
  | 'ringTextFit'
  | 'textColor'
  | 'textOutline'
  | 'sliceDisplay'
  | 'sliceLayout'
  | 'favoritesIconSize'
  | 'iconSize'
>;

export const EMPTY_DATA: FavoritesData = {
  favoritesEnabled: true,
  favoritesCategoriesEnabled: false,
  favoriteApps: [],
  favoriteCategories: [],
  favoriteCategoryColors: {},
  favoritesNav: 'center',
  favoritesMarkDuplicates: false,
  favoriteIcons: true,
  iconSize: 100,
  ringText: 'inside',
  ringTextSize: 11,
  ringTextFit: false,
  textColor: '',
  textOutline: true,
  sliceDisplay: 'both',
  sliceLayout: 'center',
};

type FavoriteApp = FavoritesData['favoriteApps'][number];

// Ein Programm zählt in jeder Kategorie, in der es liegt, und einmal im äußeren Standardkreis.
function occurrences(app: FavoriteApp, categories: readonly string[]): number {
  const inCategories = app.categories.filter((name) => categories.includes(name)).length;
  return inCategories + (inCategories === 0 || app.showOutside ? 1 : 0);
}

/** Aus den Favoriten wird das Menü, das die Torte zeichnet. */
export function toMenuModel(data: FavoritesData): MenuModel {
  const { favoriteApps, favoriteCategories } = data;
  const categories = data.favoritesCategoriesEnabled ? favoriteCategories : [];
  const appItem = (app: FavoriteApp, scope: string): ModelItem => {
    const count = categories.length > 0 ? occurrences(app, categories) : 1;
    const marked = data.favoritesMarkDuplicates && count >= 2;
    return {
      id: `app:${scope}:${app.path}`,
      label: marked ? `${app.name} ×${String(count)}` : app.name,
      path: app.path,
      hideLabel: app.showText === false,
    };
  };
  const look = {
    nav: data.favoritesNav,
    icons: data.favoriteIcons,
    ringLook: favoritesLook(data as Settings),
    iconSize: data.favoritesIconSize ?? undefined,
  };

  if (!data.favoritesEnabled) return { ...look, apps: [] };
  if (categories.length === 0) {
    return { ...look, apps: favoriteApps.map((app) => appItem(app, 'all')) };
  }
  const outside = favoriteApps.filter(
    (app) => !app.categories.some((name) => categories.includes(name)) || app.showOutside,
  );
  return {
    ...look,
    apps: categories.map((name) => ({
      id: `category:${name}`,
      label: name,
      color: data.favoriteCategoryColors[name],
      children: favoriteApps
        .filter((app) => app.categories.includes(name))
        .map((app) => appItem(app, name)),
    })),
    root: outside.map((app) => appItem(app, 'root')),
  };
}
