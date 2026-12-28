import { localizePlugin } from '../plugin-name.ts';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PluginListRow } from '../PluginListRow.tsx';
import { PluginDetails } from '../PluginDetails.tsx';
import { PluginDropZone } from '../PluginDropZone.tsx';
import { ConfirmDialog } from '../ConfirmDialog.tsx';
import { Section } from '../Section.tsx';
import {
  choosePluginFile,
  inspectPlugin,
  installPlugin,
  listPlugins,
  removePlugin,
  type PluginInspection,
  type PluginManifest,
} from '../plugins-api.ts';

interface Candidate extends PluginInspection {
  readonly file: string;
}

/** Plugins installieren und entfernen. Vor dem Installieren sieht man, was das Plugin darf. */
export function PluginsPage({ onOpen }: { readonly onOpen: (plugin: string) => void }) {
  const { t, i18n } = useTranslation();
  const [plugins, setPlugins] = useState<readonly PluginManifest[]>([]);
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  // Höchstens eine Beschreibung ist zugleich offen.
  const [info, setInfo] = useState<string | null>(null);
  // Das Plugin, dessen Entfernen noch bestätigt werden muss.
  const [leaving, setLeaving] = useState<PluginManifest | null>(null);

  useEffect(() => {
    void listPlugins().then(setPlugins);
  }, []);

  // Rust meldet Fehler als kurze Kennung; der Satz dazu steht in den Sprachdateien.
  async function run(job: () => Promise<void>) {
    try {
      await job();
      setError('');
    } catch (reason) {
      setError(t(`settings.plugins.errors.${String(reason)}`));
    }
  }

  // Prüft die Datei; installiert wird erst nach der Rückfrage, was das Plugin darf.
  async function inspect(file: string) {
    // Eine vorherige Rückfrage darf bei einer fehlerhaften Datei nicht stehen bleiben.
    setCandidate(null);
    setNotice('');
    await run(async () => {
      const found = { file, ...(await inspectPlugin(file)) };
      // Ein Update mit denselben Rechten ersetzt die alte Version ohne Rückfrage.
      if (found.needsConsent) setCandidate(found);
      else await install(found);
    });
  }

  async function pickFile() {
    const file = await choosePluginFile(t('settings.plugins.chooseTitle'));
    if (file !== null) await inspect(file);
  }

  function dropFiles(files: readonly string[]) {
    const [file, ...others] = files;
    if (file === undefined) return;
    if (others.length > 0) {
      setCandidate(null);
      setNotice('');
      setError(t('settings.plugins.errors.oneFile'));
      return;
    }
    void inspect(file);
  }

  async function install({ file, manifest, installedVersion }: Candidate) {
    await run(async () => {
      await installPlugin(file, manifest.permissions);
      setCandidate(null);
      setPlugins(await listPlugins());
      if (installedVersion !== null) {
        setNotice(
          t('settings.plugins.updated', {
            name: manifest.name,
            from: installedVersion,
            to: manifest.version,
          }),
        );
      }
    });
  }

  async function remove(id: string) {
    await run(async () => {
      await removePlugin(id);
      setPlugins(await listPlugins());
    });
  }

  return (
    <>
      <Section id="install" icon="upload" title={t('settings.cards.install.title')} first>
        <div className="expander__block">
          <p className="settings__note">{t('settings.plugins.hint')}</p>
          <p className="settings__note">{t('settings.plugins.isolated')}</p>
          <PluginDropZone onFiles={dropFiles}>
            <button
              type="button"
              className="btn-small btn-solid"
              onClick={() => {
                void pickFile();
              }}
            >
              {t('settings.plugins.choose')}
            </button>
          </PluginDropZone>
          <p className="note note--warn plugin-warning">
            <strong>{t('settings.plugins.foreignTitle')}</strong> {t('settings.plugins.foreign')}
          </p>
          {error !== '' && (
            <p role="alert" className="settings__error">
              {error}
            </p>
          )}

          {notice !== '' && (
            <p role="status" className="settings__note">
              {notice}
            </p>
          )}

          {candidate !== null && (
            <fieldset>
              <legend>
                {candidate.installedVersion === null
                  ? t('settings.plugins.confirm', {
                      name: localizePlugin(candidate.manifest, i18n.language).name,
                    })
                  : t('settings.plugins.confirmUpdate', {
                      name: localizePlugin(candidate.manifest, i18n.language).name,
                      version: candidate.manifest.version,
                    })}
              </legend>
              <p>{localizePlugin(candidate.manifest, i18n.language).description}</p>
              <PluginDetails plugin={candidate.manifest} />
              <p className="settings__note">{t('settings.plugins.wants')}</p>
              <ul>
                {candidate.manifest.permissions.map((permission) => (
                  <li key={permission}>{t(`settings.plugins.permissions.${permission}`)}</li>
                ))}
              </ul>
              <span className="settings__profile-buttons">
                <button
                  type="button"
                  className="btn-small btn-solid"
                  onClick={() => {
                    void install(candidate);
                  }}
                >
                  {t(
                    candidate.installedVersion === null
                      ? 'settings.plugins.install'
                      : 'settings.plugins.update',
                  )}
                </button>
                <button
                  type="button"
                  className="btn-small btn-quiet"
                  onClick={() => {
                    setCandidate(null);
                  }}
                >
                  {t('settings.plugins.cancel')}
                </button>
              </span>
            </fieldset>
          )}
        </div>
      </Section>

      <Section id="installed" icon="plugin" title={t('settings.plugins.installed')}>
        <div className="expander__block">
          {plugins.length === 0 && <p className="settings__note">{t('settings.plugins.none')}</p>}
          <ul className="row-list">
            {plugins.map((plugin) => (
              <PluginListRow
                key={plugin.id}
                plugin={plugin}
                onOpen={() => {
                  onOpen(plugin.id);
                }}
                infoShown={info === plugin.id}
                onInfo={() => {
                  setInfo(info === plugin.id ? null : plugin.id);
                }}
                onRemove={() => {
                  setLeaving(plugin);
                }}
              />
            ))}
          </ul>
        </div>
      </Section>

      <ConfirmDialog
        question={
          leaving === null
            ? null
            : {
                title: t('settings.plugins.removeTitle', {
                  name: localizePlugin(leaving, i18n.language).name,
                }),
                text: t('settings.plugins.removeText'),
              }
        }
        confirmLabel={t('settings.plugins.remove')}
        onAnswer={(confirmed) => {
          if (confirmed && leaving !== null) void remove(leaving.id);
          setLeaving(null);
        }}
      />
    </>
  );
}
