import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createQuitShortcut,
  createSettingsShortcut,
  crashTest,
  quitShortcutExists,
  removeQuitShortcut,
  removeSettingsShortcut,
  settingsShortcutExists,
} from '../settings-api.ts';
import type { PageProps } from './page-props.ts';

/** Werkzeuge für die Entwicklung: das Fehlerfenster ausprobieren und die zweite Verknüpfung anlegen. */
export function DevTools({ settings, change }: PageProps) {
  const { t } = useTranslation();
  const [shortcut, setShortcut] = useState(false);

  const [quit, setQuit] = useState(false);

  useEffect(() => {
    void settingsShortcutExists().then(setShortcut);
    void quitShortcutExists().then(setQuit);
  }, []);

  function toggleQuit(on: boolean) {
    void (on ? createQuitShortcut() : removeQuitShortcut()).then(quitShortcutExists).then(setQuit);
  }

  // Der Haken zeigt, was wirklich auf dem Desktop liegt, nicht nur, was angeklickt wurde.
  function toggleShortcut(on: boolean) {
    void (on ? createSettingsShortcut() : removeSettingsShortcut())
      .then(settingsShortcutExists)
      .then(setShortcut);
  }

  return (
    <>
      <fieldset>
        <legend>{t('settings.dev.ringLegend')}</legend>
        <p className="settings__note">{t('settings.dev.ringHint')}</p>
        <label className="settings__option">
          <input
            type="checkbox"
            checked={settings.devThirdRing}
            onChange={(event) => {
              change({ ...settings, devThirdRing: event.target.checked });
            }}
          />
          {t('settings.dev.ringOption')}
        </label>
      </fieldset>
      <fieldset>
        <legend>{t('settings.dev.crashLegend')}</legend>
        <p className="settings__note">{t('settings.dev.crashHint')}</p>
        <button
          type="button"
          onClick={() => {
            void crashTest();
          }}
        >
          {t('settings.dev.crashButton')}
        </button>
      </fieldset>
      <fieldset>
        <legend>{t('settings.dev.shortcutLegend')}</legend>
        <p className="settings__note">{t('settings.dev.shortcutHint')}</p>
        <label className="settings__option">
          <input
            type="checkbox"
            checked={shortcut}
            onChange={(event) => {
              toggleShortcut(event.target.checked);
            }}
          />
          {t('settings.dev.shortcutOption')}
        </label>
      </fieldset>
      <fieldset>
        <legend>{t('settings.dev.quitLegend')}</legend>
        <p className="settings__note">{t('settings.dev.quitHint')}</p>
        <label className="settings__option">
          <input
            type="checkbox"
            checked={quit}
            onChange={(event) => {
              toggleQuit(event.target.checked);
            }}
          />
          {t('settings.dev.quitOption')}
        </label>
      </fieldset>
    </>
  );
}
