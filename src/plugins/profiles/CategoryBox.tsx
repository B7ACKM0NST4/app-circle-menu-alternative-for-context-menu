import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { CategoryHotkey } from '../../settings/CategoryHotkey.tsx';
import { autoProfileName } from '../../settings/profile-name.ts';
import {
  effectiveProfile,
  type Hotkey,
  type Profile,
  type ProfileCategory,
} from '../../settings/settings-api.ts';

interface CategoryBoxProps {
  readonly category: ProfileCategory;
  readonly hotkeyTaken: boolean;
  readonly hotkeySuggestion: Hotkey;
  readonly onHotkey: (hotkey: Hotkey | null) => void;
  readonly active: boolean;
  readonly deletable: boolean;
  readonly onLoad: (profile: Profile) => void;
  readonly onActivate: () => void;
  readonly onDeleteCategory: () => void;
  readonly onSave: (name: string) => Promise<void>;
  readonly onDeleteProfile: (name: string) => void;
  readonly onStar: (name: string | null) => void;
}

/** Eine Kategorie mit ihrer Tastenkombination und ihren Profilen. */
export function CategoryBox({
  category,
  hotkeyTaken,
  hotkeySuggestion,
  onHotkey,
  active,
  deletable,
  onLoad,
  onActivate,
  onDeleteCategory,
  onSave,
  onDeleteProfile,
  onStar,
}: CategoryBoxProps) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const starred = effectiveProfile(category)?.name;
  // Zuletzt gespeichert zuerst, damit das Profil, das ohne eigene Wahl gilt, oben steht.
  const profiles = [...category.profiles].sort((a, b) => b.savedAt - a.savedAt);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    // Ohne eigenen Namen entsteht einer aus Datum, Uhrzeit und Kategorie.
    const trimmed = name.trim();
    void onSave(trimmed === '' ? autoProfileName(category.name) : trimmed).then(() => {
      setName('');
    });
  }

  return (
    <section className="settings__category" aria-label={category.name}>
      <header className="settings__category-head">
        <h3>
          {category.name}
          {active && <small> {t('settings.profiles.categories.inUse')}</small>}
        </h3>
        <span className="settings__profile-buttons">
          {!active && (
            <button type="button" className="btn-small btn-solid" onClick={onActivate}>
              {t('settings.profiles.categories.use')}
            </button>
          )}
          {deletable && (
            <button
              type="button"
              className="btn-small btn-danger btn-end"
              aria-label={t('settings.profiles.categories.remove', { name: category.name })}
              onClick={onDeleteCategory}
            >
              {t('settings.profiles.delete')}
            </button>
          )}
        </span>
      </header>

      <CategoryHotkey
        hotkey={category.hotkey}
        suggestion={hotkeySuggestion}
        taken={hotkeyTaken}
        onChange={onHotkey}
      />

      <form className="settings__profile-form" onSubmit={submit}>
        <input
          type="text"
          value={name}
          placeholder={t('settings.profiles.placeholder')}
          aria-label={t('settings.profiles.placeholder')}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <button type="submit" className="btn-small btn-solid">
          {name.trim() === '' ? t('settings.profiles.saveAuto') : t('settings.profiles.save')}
        </button>
      </form>

      {profiles.length === 0 ? (
        <p className="settings__note">{t('settings.profiles.empty')}</p>
      ) : (
        <ul className="settings__profiles">
          {profiles.map((profile) => {
            const isStar = profile.name === starred;
            const pinned = category.starred === profile.name;
            return (
              <li key={profile.name}>
                <span className="settings__profile-name">
                  <span>
                    {profile.name}
                    {isStar && !pinned && (
                      <small> {t('settings.profiles.categories.automatic')}</small>
                    )}
                  </span>
                  <small className="settings__profile-theme">
                    {t('settings.profiles.theme')}{' '}
                    {profile.settings.themeMode === 'system'
                      ? t('settings.theme.system')
                      : t(`settings.theme.${profile.settings.theme}`)}
                  </small>
                </span>
                <span className="settings__profile-buttons">
                  <button
                    type="button"
                    className="settings__star btn-small btn-quiet btn-warning"
                    aria-pressed={isStar}
                    title={t(
                      pinned
                        ? 'settings.profiles.categories.unstar'
                        : 'settings.profiles.categories.star',
                    )}
                    onClick={() => {
                      onStar(pinned ? null : profile.name);
                    }}
                  >
                    ★
                  </button>
                  <button
                    type="button"
                    className="btn-small btn-solid"
                    onClick={() => {
                      onLoad(profile);
                    }}
                  >
                    {t('settings.profiles.load')}
                  </button>
                  <button
                    type="button"
                    className="btn-small btn-warning"
                    title={t('settings.profiles.overwriteHint')}
                    onClick={() => {
                      void onSave(profile.name);
                    }}
                  >
                    {t('settings.profiles.overwrite')}
                  </button>
                  <button
                    type="button"
                    className="btn-small btn-danger btn-end"
                    aria-label={t('settings.profiles.remove', { name: profile.name })}
                    onClick={() => {
                      onDeleteProfile(profile.name);
                    }}
                  >
                    {t('settings.profiles.delete')}
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
