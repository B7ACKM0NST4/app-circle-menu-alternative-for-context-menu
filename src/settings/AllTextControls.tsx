import { useTranslation } from 'react-i18next';
import { setAllShowText } from './favorites-edit.ts';
import type { Settings } from './settings-api.ts';

interface Props {
  readonly settings: Settings;
  readonly change: (next: Settings) => void;
}

/** „Text in allen Programmen anzeigen“: schaltet den Text bei allen Favoriten auf einmal. */
export function AllTextControls({ settings, change }: Props) {
  const { t } = useTranslation();
  return (
    <fieldset>
      <legend>{t('settings.textAll.legend')}</legend>
      <p className="favorites__all-text">
        {[true, false].map((on) => (
          <button
            key={String(on)}
            type="button"
            className="btn-small"
            onClick={() => {
              change({ ...settings, favoriteApps: setAllShowText(settings.favoriteApps, on) });
            }}
          >
            {t(on ? 'settings.textAll.on' : 'settings.textAll.off')}
          </button>
        ))}
      </p>
      <p className="settings__note">{t('settings.textAll.hint')}</p>
    </fieldset>
  );
}
