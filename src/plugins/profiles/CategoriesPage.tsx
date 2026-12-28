import { useEffect, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  activateCategory,
  addCategory,
  deleteCategory,
  deleteProfile,
  profileStore,
  saveProfile,
  sameHotkey,
  setCategoryHotkey,
  setStar,
  suggestCategoryHotkey,
  type ProfileCategory,
  type ProfileStore,
  type Settings,
} from '../../settings/settings-api.ts';
import { CategoryBox } from './CategoryBox.tsx';
import { DeleteDialog, type DeleteChoice } from '../../settings/DeleteDialog.tsx';
import { ProfileLayoutPreview } from '../../settings/ProfileLayoutPreview.tsx';
import { Section } from '../../settings/Section.tsx';
import { Segmented } from '../../settings/Segmented.tsx';
import { TrayMenuOptions } from '../../settings/TrayMenuOptions.tsx';
import type { PageProps } from '../../settings/pages/page-props.ts';

const LAYOUTS = ['stacked', 'side'] as const;
const SWITCHES = ['discard', 'save'] as const;

/** Gleiche Kombination bei einer anderen Kategorie oder als Auslöser des Tortenmenüs? */
function isHotkeyTaken(
  category: ProfileCategory,
  all: readonly ProfileCategory[],
  settings: Settings,
): boolean {
  const own = category.hotkey;
  if (own === null) return false;
  const usedByOther = all.some(
    (other) =>
      other.name !== category.name && other.hotkey !== null && sameHotkey(other.hotkey, own),
  );
  return usedByOther || (settings.trigger === 'hotkey' && sameHotkey(settings.hotkey, own));
}

interface CategoriesPageProps extends PageProps {
  // Geladen wird vom Programm, denn das Plugin kennt die Einstellungen der Profile nicht.
  readonly onLoadProfile: (category: string, name: string) => void;
}

/** Einstellungsprofile in Kategorien: sichern, laden, mit Sternchen festlegen, im Tray wählen. */
export function CategoriesPage({ settings, change, onLoadProfile }: CategoriesPageProps) {
  const { t } = useTranslation();
  const dir = settings.profilesDir;
  const [store, setStore] = useState<ProfileStore | null>(null);
  const [newCategory, setNewCategory] = useState('');
  const [error, setError] = useState('');
  // Was gelöscht werden soll, bis der Nutzer in der Rückfrage antwortet.
  const [pendingDelete, setPendingDelete] = useState<{
    kind: 'profile' | 'category';
    category: string;
    name: string;
  } | null>(null);

  // Liste und Pfad gehören zum gewählten Ordner; ein Tray-Wechsel ändert die Einstellungen.
  useEffect(() => {
    void profileStore(dir).then(setStore);
  }, [dir, settings]);

  // Führt eine Änderung der Datei aus und zeigt den neuen Stand oder die Fehlermeldung.
  async function run(job: () => Promise<ProfileStore>) {
    try {
      setStore(await job());
      setError('');
    } catch (reason) {
      setError(String(reason));
    }
  }

  async function activate(name: string) {
    try {
      const next = await activateCategory(dir, name);
      if (next !== null) change(next);
      setStore(await profileStore(dir));
      setError('');
    } catch (reason) {
      setError(String(reason));
    }
  }

  // Antwort der Rückfrage: ganz löschen, in der Sicherung behalten oder abbrechen.
  function answerDelete(choice: DeleteChoice | null) {
    const target = pendingDelete;
    setPendingDelete(null);
    if (target === null || choice === null) return;
    const keep = choice === 'keep';
    void run(() =>
      target.kind === 'category'
        ? deleteCategory(dir, target.name, keep)
        : deleteProfile(dir, target.category, target.name, keep),
    );
  }

  function submitCategory(event: SubmitEvent) {
    event.preventDefault();
    void run(() => addCategory(dir, newCategory)).then(() => {
      setNewCategory('');
    });
  }

  return (
    <>
      <DeleteDialog target={pendingDelete} onChoose={answerDelete} />
      <Section id="profiles" icon="person" title={t('settings.profilesTabs.profiles')} first>
        <div className="expander__block">
          <p className="settings__note">{t('settings.profiles.hint')}</p>
          <form className="settings__profile-form" onSubmit={submitCategory}>
            <input
              type="text"
              value={newCategory}
              placeholder={t('settings.profiles.categories.placeholder')}
              aria-label={t('settings.profiles.categories.placeholder')}
              onChange={(event) => {
                setNewCategory(event.target.value);
              }}
            />
            <button type="submit" className="btn-small" disabled={newCategory.trim() === ''}>
              {t('settings.profiles.categories.add')}
            </button>
          </form>
          {error !== '' && (
            <p role="alert" className="settings__error">
              {error}
            </p>
          )}

          <div className="settings__categories" data-layout={settings.profileLayout}>
            {store?.categories.map((category, index) => (
              <CategoryBox
                key={category.name}
                category={category}
                hotkeyTaken={isHotkeyTaken(category, store.categories, settings)}
                hotkeySuggestion={suggestCategoryHotkey(index)}
                onHotkey={(hotkey) => {
                  void run(() => setCategoryHotkey(dir, category.name, hotkey));
                }}
                active={category.name === store.active}
                deletable={store.categories.length > 1}
                onLoad={(profile) => {
                  onLoadProfile(category.name, profile.name);
                }}
                onActivate={() => {
                  void activate(category.name);
                }}
                onDeleteCategory={() => {
                  setPendingDelete({
                    kind: 'category',
                    category: category.name,
                    name: category.name,
                  });
                }}
                onSave={(name) => run(() => saveProfile(dir, category.name, name, settings))}
                onDeleteProfile={(name) => {
                  setPendingDelete({ kind: 'profile', category: category.name, name });
                }}
                onStar={(name) => {
                  void run(() => setStar(dir, category.name, name));
                }}
              />
            ))}
          </div>
        </div>
      </Section>
      <Section id="tray" icon="apps" title={t('settings.profilesTabs.tray')}>
        <TrayMenuOptions settings={settings} change={change} />
      </Section>
      <Section
        id="view"
        icon="eye"
        title={t('settings.profilesTabs.view')}
        hint={t('settings.profiles.layout.explain')}
      >
        <div className="expander__block">
          <div
            className="choice-cards"
            role="radiogroup"
            aria-label={t('settings.profiles.layout.legend')}
          >
            {LAYOUTS.map((kind) => (
              <label key={kind} className="choice-card">
                <input
                  type="radio"
                  name="profile-layout"
                  checked={settings.profileLayout === kind}
                  onChange={() => {
                    change({ ...settings, profileLayout: kind });
                  }}
                />
                <ProfileLayoutPreview kind={kind} />
                <span className="row-label">{t(`settings.profiles.layout.${kind}`)}</span>
              </label>
            ))}
          </div>
        </div>
      </Section>
      <Section
        id="switch"
        icon="save"
        title={t('settings.profilesTabs.switch')}
        hint={t('settings.profiles.switch.hint')}
      >
        <div className="expander__block">
          <Segmented
            label={t('settings.profiles.switch.legend')}
            options={SWITCHES.map((value) => ({
              value,
              title: t(`settings.profiles.switch.${value}`),
            }))}
            selected={settings.traySwitch}
            onSelect={(traySwitch) => {
              change({ ...settings, traySwitch });
            }}
          />
        </div>
      </Section>
    </>
  );
}
