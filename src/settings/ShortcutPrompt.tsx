import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createDesktopShortcut, type Settings } from './settings-api.ts';

interface ShortcutPromptProps {
  readonly settings: Settings;
  readonly change: (next: Settings) => void;
}

/** Einmalige Frage beim ersten Öffnen der Oberfläche: Desktop-Verknüpfung anlegen? */
export function ShortcutPrompt({ settings, change }: ShortcutPromptProps) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);

  // Die Frage gilt als beantwortet, egal wie; sonst käme sie bei jedem Start wieder.
  function answer() {
    change({ ...settings, shortcutAsked: true });
  }

  async function accept() {
    try {
      await createDesktopShortcut();
      answer();
    } catch {
      setFailed(true);
    }
  }

  return (
    <section className="settings__prompt" role="alertdialog" aria-label={t('shortcut.title')}>
      <h2>{t('shortcut.title')}</h2>
      <p>{t('shortcut.text')}</p>
      {failed && <p role="alert">{t('shortcut.failed')}</p>}
      <span className="settings__profile-buttons">
        <button
          type="button"
          onClick={() => {
            void accept();
          }}
        >
          {t('shortcut.yes')}
        </button>
        <button type="button" onClick={answer}>
          {t('shortcut.no')}
        </button>
      </span>
    </section>
  );
}
