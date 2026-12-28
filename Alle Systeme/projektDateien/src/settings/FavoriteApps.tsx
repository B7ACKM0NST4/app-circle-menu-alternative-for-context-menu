import { useEffect, useMemo, useState } from 'react';
import { validColor } from './category-colors.ts';
import { useTranslation } from 'react-i18next';
import {
  addFavorite,
  addToBox,
  appsInBox,
  moveToBox,
  moveWithinBox,
  removeFavorite,
  removeFromBox,
  reorderWithinBox,
  setShowOutside,
  toggleShowText,
  type Box,
} from './favorites-edit.ts';
import { AllTextControls } from './AllTextControls.tsx';
import { FavoriteBox } from './FavoriteBox.tsx';
import {
  listInstalledApps,
  type FavoriteApp,
  type InstalledApp,
  type Settings,
} from './settings-api.ts';
import { usePointerDrag } from './use-pointer-drag.ts';

interface Props {
  readonly settings: Settings;
  readonly change: (next: Settings) => void;
}

// Was man beim Ziehen in der Hand hält: ein Programm aus dem Startmenü oder ein Favorit aus einem Kreis.
type Payload =
  | { readonly kind: 'installed'; readonly app: InstalledApp }
  | { readonly kind: 'favorite'; readonly path: string; readonly from: Box };

const ROOT_DROP = 'root';
const CATEGORY_DROP = 'category:';
const REMOVE_DROP = 'remove';

const dropIdOf = (box: Box) => (box === null ? ROOT_DROP : `${CATEGORY_DROP}${box}`);

// Ein Eintrag in einem Kasten ist selbst ein Ablageziel: Dort ablegen heißt, an seine Stelle setzen.
const ITEM_DROP = 'item:';

const itemDropId = (box: Box, path: string) =>
  `${ITEM_DROP}${JSON.stringify([dropIdOf(box), path])}`;

/** Zerlegt ein Eintrags-Ziel in Kasten-Ziel und Pfad; bei anderen Zielen gibt es keinen Pfad. */
function splitItemDrop(target: string): { box: string; path: string | null } {
  if (!target.startsWith(ITEM_DROP)) return { box: target, path: null };
  try {
    const parsed: unknown = JSON.parse(target.slice(ITEM_DROP.length));
    if (Array.isArray(parsed) && typeof parsed[0] === 'string' && typeof parsed[1] === 'string') {
      return { box: parsed[0], path: parsed[1] };
    }
  } catch {
    // Kein gültiges Ziel: wie ein unbekanntes Ziel behandeln.
  }
  return { box: '', path: null };
}

function boxOfDrop(target: string): Box | undefined {
  const { box } = splitItemDrop(target);
  if (box === ROOT_DROP) return null;
  return box.startsWith(CATEGORY_DROP) ? box.slice(CATEGORY_DROP.length) : undefined;
}

/**
 * Favoriten in zwei Schritten: oben die Programme aus dem Startmenü, darunter ein Kasten für jeden
 * Kreis der Torte. Ein Programm darf in mehreren Kästen stehen; man bringt es durch Ziehen hinein.
 */
export function FavoriteApps({ settings, change }: Props) {
  const { t } = useTranslation();
  const [installed, setInstalled] = useState<InstalledApp[]>([]);
  const [search, setSearch] = useState('');
  const useCategories =
    settings.favoritesCategoriesEnabled && settings.favoriteCategories.length > 0;
  const boxes: readonly Box[] = useCategories ? [null, ...settings.favoriteCategories] : [null];
  const apps = settings.favoriteApps;

  useEffect(() => {
    void listInstalledApps().then(setInstalled);
  }, []);

  function update(next: readonly FavoriteApp[]) {
    change({ ...settings, favoriteApps: next });
  }

  // „×“ nimmt das Programm aus dem Kasten; im Standardkasten ohne weitere Kästen fliegt es ganz raus.
  function removeApp(path: string, box: Box) {
    const app = apps.find((entry) => entry.path === path);
    const onlyHere = !useCategories || (app?.categories.length === 0 && box === null);
    update(onlyHere ? removeFavorite(apps, path) : removeFromBox(apps, path, box));
  }

  const { ghost, overTarget, start } = usePointerDrag<Payload>((payload, target) => {
    if (payload.kind === 'favorite' && target === REMOVE_DROP) {
      removeApp(payload.path, payload.from);
      return;
    }
    const box = boxOfDrop(target);
    if (box === undefined) return;
    if (payload.kind === 'installed') {
      const existing = apps.find((app) => app.path === payload.app.path);
      const added = addToBox(addFavorite(apps, payload.app), payload.app.path, box);
      // Neu oder bisher nur im Standardkreis: Es zieht um und steht nicht zusätzlich außen.
      const moves = existing === undefined || existing.categories.length === 0;
      update(moves && box !== null ? setShowOutside(added, payload.app.path, false) : added);
      return;
    }
    const { path: targetPath } = splitItemDrop(target);
    // Im selben Kasten auf einen anderen Eintrag: umsortieren statt verschieben.
    if (targetPath !== null && payload.from === box) {
      update(reorderWithinBox(apps, payload.path, box, targetPath));
      return;
    }
    update(moveToBox(apps, payload.path, payload.from, box));
  });

  const chosen = useMemo(() => new Set(apps.map((app) => app.path)), [apps]);
  const query = search.trim().toLowerCase();
  const shown = installed.filter((app) => app.name.toLowerCase().includes(query));

  return (
    <>
      <fieldset data-drop={REMOVE_DROP} className="favorites__picker">
        <legend>
          {t(
            useCategories
              ? 'settings.favorites.apps.legend'
              : 'settings.favorites.apps.legendSingle',
          )}
        </legend>
        <p className="settings__note">
          {t(
            useCategories
              ? 'settings.favorites.apps.pickDrag'
              : 'settings.favorites.apps.pickSingle',
          )}
        </p>
        <input
          type="search"
          className="settings__search"
          value={search}
          placeholder={t('settings.favorites.apps.search')}
          aria-label={t('settings.favorites.apps.search')}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
        />
        <ul className="favorites__items favorites__items--scroll">
          {shown.map((app) => (
            <li
              key={app.path}
              className={useCategories ? 'favorites__item is-draggable' : 'favorites__item'}
              // Ohne Kategorien gibt es nur einen Kreis; dann braucht es kein Ziehen.
              onPointerDown={
                useCategories
                  ? (event) => {
                      start(event, { kind: 'installed', app }, app.name);
                    }
                  : undefined
              }
            >
              <span>{app.name}</span>
              {chosen.has(app.path) && !useCategories ? (
                <button
                  type="button"
                  className="btn-small btn-danger"
                  onClick={() => {
                    update(removeFavorite(apps, app.path));
                  }}
                >
                  {t('settings.favorites.apps.remove')}
                </button>
              ) : chosen.has(app.path) ? (
                <span className="favorites__chosen">{t('settings.favorites.apps.chosen')}</span>
              ) : (
                <button
                  type="button"
                  className="btn-small btn-solid"
                  onClick={() => {
                    update(addFavorite(apps, app));
                  }}
                >
                  {t('settings.favorites.apps.add')}
                </button>
              )}
            </li>
          ))}
        </ul>
      </fieldset>

      <AllTextControls settings={settings} change={change} />

      {useCategories && (
        <fieldset>
          <legend>{t('settings.favorites.boxes.legend')}</legend>
          <p className="settings__note">{t('settings.favorites.boxes.hint')}</p>
          <div className="favorites__boxes">
            {boxes.map((box) => (
              <FavoriteBox
                key={box ?? ROOT_DROP}
                dropId={dropIdOf(box)}
                title={box ?? t('settings.favorites.boxes.root')}
                hint={box === null ? t('settings.favorites.boxes.rootHint') : undefined}
                color={box === null ? undefined : validColor(settings.favoriteCategoryColors[box])}
                apps={appsInBox(apps, box)}
                isOver={overTarget !== null && boxOfDrop(overTarget) === box}
                itemDropId={(path) => itemDropId(box, path)}
                onRemove={(path) => {
                  removeApp(path, box);
                }}
                onToggleText={(path) => {
                  update(toggleShowText(apps, path));
                }}
                onMove={(path, step) => {
                  update(moveWithinBox(apps, path, box, step));
                }}
                onDragStart={(event, app) => {
                  start(event, { kind: 'favorite', path: app.path, from: box }, app.name);
                }}
              />
            ))}
          </div>
        </fieldset>
      )}
      {ghost !== null && (
        <div
          className="favorites__ghost"
          style={{ left: ghost.x, top: ghost.y }}
          aria-hidden="true"
        >
          {ghost.label}
        </div>
      )}
    </>
  );
}
