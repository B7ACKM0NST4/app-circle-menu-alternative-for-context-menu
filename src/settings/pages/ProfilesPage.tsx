import { useEffect, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { chooseFolder } from '../choose-folder.ts';
import { DeleteDialog, type DeleteChoice } from '../DeleteDialog.tsx';
import { autoProfileName } from '../profile-name.ts';
import {
  deleteProfile,
  hasDefaultProfiles,
  moveProfiles,
  profileStore,
  profilesLocation,
  saveProfile,
  type Profile,
  type ProfileStore,
  type Settings,
} from '../settings-api.ts';
import { Section } from '../Section.tsx';
import type { PageProps } from './page-props.ts';

/** Was zum Programm gehört und beim Laden eines Profils bleibt, wie es ist. */
function keepProgramSettings(profile: Settings, current: Settings): Settings {
  return {
    ...profile,
    uiTheme: current.uiTheme,
    uiAnimation: current.uiAnimation,
    multipleSections: current.multipleSections,
    devThirdRing: current.devThirdRing,
    language: current.language,
    profilesDir: current.profilesDir,
    shortcutAsked: current.shortcutAsked,
    profileLayout: current.profileLayout,
    trayCategoryMenu: current.trayCategoryMenu,
    trayCategoryPosition: current.trayCategoryPosition,
    traySwitch: current.traySwitch,
  };
}

/**
 * Einstellungsprofile als eine Liste: sichern, laden, überschreiben, löschen. Kategorien verwaltet
 * das Plugin; hier stehen die Profile aller Kategorien, damit keines verschwindet.
 */
export function ProfilesPage({ settings, change }: PageProps) {
  const { t } = useTranslation();
  const dir = settings.profilesDir;
  const [store, setStore] = useState<ProfileStore | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<{
    kind: 'profile';
    category: string;
    name: string;
  } | null>(null);
  useEffect(() => {
    // Eine unlesbare Datei wird gemeldet, statt als leere Liste zu erscheinen.
    profileStore(dir)
      .then((loaded) => {
        setStore(loaded);
        setError('');
      })
      .catch((reason: unknown) => {
        setStore(null);
        setError(String(reason));
      });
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

  function answerDelete(choice: DeleteChoice | null) {
    const target = pendingDelete;
    setPendingDelete(null);
    if (target === null || choice === null) return;
    void run(() => deleteProfile(dir, target.category, target.name, choice === 'keep'));
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (store === null) return;
    // Ohne eigenen Namen entsteht einer aus Datum und Uhrzeit.
    const chosen = name.trim() === '' ? autoProfileName(store.active) : name.trim();
    void run(() => saveProfile(dir, store.active, chosen, settings)).then(() => {
      setName('');
    });
  }

  // Zuletzt gespeichert zuerst.
  const entries = (store?.categories ?? [])
    .flatMap((category) =>
      category.profiles.map((profile) => ({ category: category.name, profile })),
    )
    .sort((a, b) => b.profile.savedAt - a.profile.savedAt);
  const showCategory = (store?.categories.length ?? 0) > 1;

  return (
    <>
      <DeleteDialog target={pendingDelete} onChoose={answerDelete} />
      <Section
        id="list"
        icon="save"
        title={t('settings.profilesTabs.profiles')}
        hint={t('settings.profiles.simpleHint')}
        first
      >
        <div className="expander__block">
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
          {error !== '' && (
            <p role="alert" className="settings__error">
              {error}
            </p>
          )}
          {store !== null && entries.length === 0 ? (
            <p className="settings__note">{t('settings.profiles.empty')}</p>
          ) : (
            <ul className="settings__profiles">
              {entries.map(({ category, profile }) => (
                <ProfileRow
                  key={`${category}/${profile.name}`}
                  profile={profile}
                  category={showCategory ? category : ''}
                  onLoad={() => {
                    change(keepProgramSettings(profile.settings, settings));
                  }}
                  onOverwrite={() => {
                    void run(() => saveProfile(dir, category, profile.name, settings));
                  }}
                  onDelete={() => {
                    setPendingDelete({ kind: 'profile', category, name: profile.name });
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      </Section>
      <Section id="folder" icon="folder" title={t('settings.profilesTabs.folder')}>
        <div className="expander__block">
          <FolderChoice settings={settings} change={change} onMoved={setStore} />
        </div>
      </Section>
    </>
  );
}

interface ProfileRowProps {
  readonly profile: Profile;
  // Leer, solange es nur eine Kategorie gibt.
  readonly category: string;
  readonly onLoad: () => void;
  readonly onOverwrite: () => void;
  readonly onDelete: () => void;
}

function ProfileRow({ profile, category, onLoad, onOverwrite, onDelete }: ProfileRowProps) {
  const { t } = useTranslation();
  return (
    <li>
      <span className="settings__profile-name">
        <span>
          {profile.name}
          {category !== '' && <small> ({category})</small>}
        </span>
        <small className="settings__profile-theme">
          {t('settings.profiles.theme')}{' '}
          {profile.settings.themeMode === 'system'
            ? t('settings.theme.system')
            : t(`settings.theme.${profile.settings.theme}`)}
        </small>
      </span>
      <span className="settings__profile-buttons">
        <button type="button" className="btn-small btn-solid" onClick={onLoad}>
          {t('settings.profiles.load')}
        </button>
        <button
          type="button"
          className="btn-small btn-warning"
          title={t('settings.profiles.overwriteHint')}
          onClick={onOverwrite}
        >
          {t('settings.profiles.overwrite')}
        </button>
        <button
          type="button"
          className="btn-small btn-danger btn-end"
          aria-label={t('settings.profiles.remove', { name: profile.name })}
          onClick={onDelete}
        >
          {t('settings.profiles.delete')}
        </button>
      </span>
    </li>
  );
}

interface FolderChoiceProps extends PageProps {
  readonly onMoved: (store: ProfileStore) => void;
}

/** Wo die Profile gespeichert werden: im Programm oder in einem eigenen Ordner. */
function FolderChoice({ settings, change, onMoved }: FolderChoiceProps) {
  const { t } = useTranslation();
  const dir = settings.profilesDir;
  const [location, setLocation] = useState('');
  // Liegen im Standardordner noch Profile, die man in den eigenen Ordner verschieben kann?
  const [hasDefault, setHasDefault] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void profilesLocation(dir).then(setLocation);
    void hasDefaultProfiles().then(setHasDefault);
  }, [dir]);

  async function pickFolder() {
    const chosen = await chooseFolder(dir, t('settings.profiles.chooseTitle'));
    if (chosen !== null) change({ ...settings, profilesDir: chosen });
  }

  async function move() {
    try {
      onMoved(await moveProfiles(dir));
      setHasDefault(await hasDefaultProfiles());
      setError('');
    } catch (reason) {
      setError(String(reason));
    }
  }

  return (
    <fieldset>
      <legend>{t('settings.profiles.where')}</legend>
      <p className="settings__path">
        <strong>
          {dir === '' ? t('settings.profiles.inProgram') : t('settings.profiles.ownFolder')}
        </strong>
      </p>
      <p className="settings__path">
        <span>{t('settings.profiles.path')}</span> <code>{location}</code>
      </p>
      <p className="settings__note settings__note--warning">
        {t('settings.profiles.adminWarning')}
      </p>
      {error !== '' && (
        <p role="alert" className="settings__error">
          {error}
        </p>
      )}
      <span className="settings__profile-buttons">
        <button
          type="button"
          className="btn-small"
          onClick={() => {
            void pickFolder();
          }}
        >
          {t('settings.profiles.choose')}
        </button>
        {dir !== '' && (
          <button
            type="button"
            className="btn-small btn-quiet"
            onClick={() => {
              change({ ...settings, profilesDir: '' });
            }}
          >
            {t('settings.profiles.useDefault')}
          </button>
        )}
        {dir !== '' && hasDefault && (
          <button
            type="button"
            className="btn-small btn-warning"
            onClick={() => {
              void move();
            }}
          >
            {t('settings.profiles.moveButton')}
          </button>
        )}
      </span>
      <p className="settings__note">{t('settings.profiles.moveHint')}</p>
      {dir !== '' && hasDefault && (
        <p className="settings__note">{t('settings.profiles.moveExplain')}</p>
      )}
    </fieldset>
  );
}
