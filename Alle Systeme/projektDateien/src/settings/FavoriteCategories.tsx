import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { clearCategoryColor, colorsInUse, setCategoryColor } from './category-colors.ts';
import { CommitColorInput } from './CommitColorInput.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import {
  addCategory,
  MAX_CATEGORY_NAME,
  removeCategory,
  renameCategory,
} from './favorites-edit.ts';
import type { Settings } from './settings-api.ts';

interface Props {
  readonly settings: Settings;
  readonly change: (next: Settings) => void;
}

// Farbe, die der Farbwähler zeigt, solange eine Kategorie noch keine eigene hat.
const PICKER_DEFAULT = '#808080';

interface CategoryColorProps {
  readonly category: string;
  readonly settings: Settings;
  // Die oben in der Liste gewählte Farbe, falls eine gewählt ist.
  readonly chosen: string | null;
  readonly onChange: (patch: Partial<Settings>) => void;
}

/** Farbwähler einer Kategorie; die Farbe der Liste oben lässt sich mit einem Klick übernehmen. */
function CategoryColor({ category, settings, chosen, onChange }: CategoryColorProps) {
  const { t } = useTranslation();
  const own = settings.favoriteCategoryColors[category];
  const pick = (color: string) => {
    onChange({
      favoriteCategoryColors: setCategoryColor(settings.favoriteCategoryColors, category, color),
    });
  };

  return (
    <span className="favorites__color">
      <CommitColorInput
        value={own ?? PICKER_DEFAULT}
        label={t('settings.favorites.categories.color', { name: category })}
        onCommit={pick}
      />
      {chosen !== null && chosen !== own && (
        <button
          type="button"
          className="btn-small"
          onClick={() => {
            pick(chosen);
          }}
        >
          <span className="favorites__swatch" style={{ background: chosen }} aria-hidden="true" />{' '}
          {t('settings.favorites.categories.useChosen')}
        </button>
      )}
      {own !== undefined && (
        <button
          type="button"
          className="btn-small btn-quiet"
          onClick={() => {
            onChange({
              favoriteCategoryColors: clearCategoryColor(settings.favoriteCategoryColors, category),
            });
          }}
        >
          {t('settings.favorites.categories.defaultColor')}
        </button>
      )}
    </span>
  );
}

/** Eigene Kategorien für die Favoriten anlegen, färben und löschen. */
export function FavoriteCategories({ settings, change }: Props) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [rejected, setRejected] = useState(false);
  // Jede Farbe steht oben nur einmal, auch wenn mehrere Kategorien sie benutzen.
  const inUse = colorsInUse(settings.favoriteCategoryColors);
  const [picked, setChosen] = useState<string | null>(null);
  // Eine Farbe, die keine Kategorie mehr benutzt, ist auch nicht mehr gewählt.
  const chosen = picked !== null && inUse.includes(picked) ? picked : null;

  function add() {
    const next = addCategory(settings.favoriteCategories, name);
    setRejected(next === null);
    if (next === null) return;
    change({ ...settings, favoriteCategories: next });
    setName('');
  }

  // Welche Kategorie gerade umbenannt wird, und der Name im Eingabefeld.
  const [renaming, setRenaming] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [renameRejected, setRenameRejected] = useState(false);

  function rename(category: string) {
    const result = renameCategory(
      settings.favoriteCategories,
      settings.favoriteApps,
      settings.favoriteCategoryColors,
      category,
      newName,
    );
    setRenameRejected(result === null);
    if (result === null) return;
    change({
      ...settings,
      favoriteCategories: result.categories,
      favoriteApps: result.apps,
      favoriteCategoryColors: result.colors,
    });
    setRenaming(null);
  }

  // Gelöscht wird erst nach der Rückfrage; bis dahin steht hier die Kategorie, um die es geht.
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  function remove(category: string) {
    const result = removeCategory(settings.favoriteCategories, settings.favoriteApps, category);
    change({
      ...settings,
      favoriteCategories: result.categories,
      favoriteApps: result.apps,
      // Die Farbe der gelöschten Kategorie fällt weg; die Farbe bleibt aber in den benutzten Farben.
      favoriteCategoryColors: clearCategoryColor(settings.favoriteCategoryColors, category),
    });
  }

  return (
    <fieldset>
      <legend>{t('settings.favorites.categories.legend')}</legend>
      <p className="settings__note">{t('settings.favorites.categories.hint')}</p>
      <form
        className="favorites__add"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <input
          type="text"
          value={name}
          maxLength={MAX_CATEGORY_NAME}
          placeholder={t('settings.favorites.categories.placeholder')}
          aria-label={t('settings.favorites.categories.placeholder')}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <button type="submit" className="btn-small btn-solid">
          {t('settings.favorites.categories.add')}
        </button>
      </form>
      {rejected && (
        <p role="alert" className="settings__note">
          {t('settings.favorites.categories.rejected')}
        </p>
      )}
      {renameRejected && (
        <p role="alert" className="settings__note">
          {t('settings.favorites.categories.rejected')}
        </p>
      )}
      <p className="settings__note">{t('settings.favorites.categories.colorHint')}</p>
      {inUse.length > 0 && (
        <div
          className="favorites__swatches"
          role="group"
          aria-label={t('settings.favorites.categories.used')}
        >
          <span>{t('settings.favorites.categories.used')}:</span>
          {inUse.map((color) => (
            <button
              key={color}
              type="button"
              className={`favorites__swatch${chosen === color ? ' is-chosen' : ''}`}
              style={{ background: color }}
              aria-pressed={chosen === color}
              aria-label={t('settings.favorites.categories.useColor', { color })}
              title={color}
              onClick={() => {
                setChosen(chosen === color ? null : color);
              }}
            />
          ))}
        </div>
      )}
      <ul className="favorites__list favorites__list--colors">
        {settings.favoriteCategories.map((category) => (
          <li key={category}>
            {renaming === category ? (
              <form
                className="favorites__add"
                onSubmit={(event) => {
                  event.preventDefault();
                  rename(category);
                }}
              >
                <input
                  type="text"
                  value={newName}
                  maxLength={MAX_CATEGORY_NAME}
                  aria-label={t('settings.favorites.categories.renameLabel', { name: category })}
                  onChange={(event) => {
                    setNewName(event.target.value);
                  }}
                />
                <button type="submit" className="btn-small btn-solid">
                  {t('settings.favorites.categories.renameSave')}
                </button>
                <button
                  type="button"
                  className="btn-small btn-quiet"
                  onClick={() => {
                    setRenaming(null);
                  }}
                >
                  {t('settings.favorites.categories.renameCancel')}
                </button>
              </form>
            ) : (
              <span>{category}</span>
            )}
            <CategoryColor
              category={category}
              settings={settings}
              chosen={chosen}
              onChange={(patch) => {
                change({ ...settings, ...patch });
              }}
            />
            {renaming !== category && (
              <button
                type="button"
                className="btn-small"
                onClick={() => {
                  setRenaming(category);
                  setNewName(category);
                  setRenameRejected(false);
                }}
              >
                {t('settings.favorites.categories.rename')}
              </button>
            )}
            <button
              type="button"
              className="btn-small btn-danger"
              onClick={() => {
                setPendingDelete(category);
              }}
            >
              {t('settings.favorites.categories.remove')}
            </button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        question={
          pendingDelete === null
            ? null
            : {
                title: t('settings.favorites.categories.confirmTitle', { name: pendingDelete }),
                text: t('settings.favorites.categories.confirmText'),
              }
        }
        confirmLabel={t('settings.favorites.categories.confirm')}
        onAnswer={(confirmed) => {
          if (confirmed && pendingDelete !== null) remove(pendingDelete);
          setPendingDelete(null);
        }}
      />
    </fieldset>
  );
}
