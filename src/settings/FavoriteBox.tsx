import type { CSSProperties, PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { FavoriteApp } from './settings-api.ts';

interface Props {
  // Wert für `data-drop`: so findet das Ziehen den Kreis unter dem Zeiger.
  readonly dropId: string;
  readonly title: string;
  readonly hint?: string | undefined;
  // Farbe der Kategorie (#rrggbb, geprüft); der Kasten zeigt sie wie die Torte.
  readonly color?: string | undefined;
  readonly apps: readonly FavoriteApp[];
  readonly isOver: boolean;
  // Ablageziel eines Eintrags; dort loszulassen setzt das gezogene Programm an dessen Stelle.
  readonly itemDropId: (path: string) => string;
  readonly onRemove: (path: string) => void;
  // Ein Programm um eine Stelle nach vorn (-1) oder hinten (1) schieben.
  readonly onMove: (path: string, step: -1 | 1) => void;
  // Namen des Programms in der Torte zeigen oder verbergen.
  readonly onToggleText: (path: string) => void;
  readonly onDragStart: (event: PointerEvent<HTMLElement>, app: FavoriteApp) => void;
}

/** Ein Kreis der Torte als Kasten: die Programme darin, zum Ziehen und zum Entfernen. */
export function FavoriteBox({
  dropId,
  title,
  hint,
  color,
  apps,
  isOver,
  itemDropId,
  onRemove,
  onMove,
  onToggleText,
  onDragStart,
}: Props) {
  const { t } = useTranslation();

  return (
    <section
      data-drop={dropId}
      data-colored={color === undefined ? undefined : 'on'}
      style={color === undefined ? undefined : ({ '--box-color': color } as CSSProperties)}
      className={`favorites__box${isOver ? ' is-over' : ''}`}
    >
      <h4>{title}</h4>
      {hint !== undefined && <p className="settings__note">{hint}</p>}
      <ul className="favorites__items">
        {apps.map((app, index) => (
          <li
            key={app.path}
            data-drop={itemDropId(app.path)}
            className="favorites__item is-draggable"
            onPointerDown={(event) => {
              onDragStart(event, app);
            }}
          >
            <span>{app.name}</span>
            <label className="favorites__text-toggle">
              <input
                type="checkbox"
                checked={app.showText !== false}
                onChange={() => {
                  onToggleText(app.path);
                }}
              />
              {t('settings.favorites.boxes.showText')}
            </label>
            <button
              type="button"
              className="btn-small btn-quiet"
              disabled={index === 0}
              aria-label={t('settings.favorites.boxes.moveUp', { name: app.name })}
              title={t('settings.favorites.boxes.moveUp', { name: app.name })}
              onClick={() => {
                onMove(app.path, -1);
              }}
            >
              ▲
            </button>
            <button
              type="button"
              className="btn-small btn-quiet"
              disabled={index === apps.length - 1}
              aria-label={t('settings.favorites.boxes.moveDown', { name: app.name })}
              title={t('settings.favorites.boxes.moveDown', { name: app.name })}
              onClick={() => {
                onMove(app.path, 1);
              }}
            >
              ▼
            </button>
            <button
              type="button"
              className="btn-small btn-quiet btn-danger"
              aria-label={t('settings.favorites.boxes.removeFrom', { name: app.name, box: title })}
              title={t('settings.favorites.boxes.removeFrom', { name: app.name, box: title })}
              onClick={() => {
                onRemove(app.path);
              }}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      {apps.length === 0 && (
        <p className="settings__note">{t('settings.favorites.boxes.dropHere')}</p>
      )}
    </section>
  );
}
