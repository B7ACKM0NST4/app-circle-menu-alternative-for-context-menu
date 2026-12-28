import type { KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { describeHotkey, isSupportedKey, pressedKey, type Hotkey } from './settings-api.ts';

const MODIFIER_CODES = /^(Control|Alt|Shift|Meta)(Left|Right)$/;

interface CategoryHotkeyProps {
  readonly hotkey: Hotkey | null;
  readonly suggestion: Hotkey;
  // Steht schon bei einer anderen Kategorie oder beim Auslöser?
  readonly taken: boolean;
  readonly onChange: (hotkey: Hotkey | null) => void;
}

/** Feld, in das man die Tastenkombination tippt, die eine Profilkategorie wählt. */
export function CategoryHotkey({ hotkey, suggestion, taken, onChange }: CategoryHotkeyProps) {
  const { t } = useTranslation();

  function record(event: KeyboardEvent<HTMLInputElement>) {
    if (MODIFIER_CODES.test(event.code)) return;
    // Tab bleibt zum Weiterspringen frei; alles andere gehört der Kombination.
    if (event.key === 'Tab') return;
    event.preventDefault();
    const hasModifier = event.ctrlKey || event.altKey || event.shiftKey || event.metaKey;
    const key = pressedKey(event);
    if (!hasModifier || !isSupportedKey(key)) return;
    onChange({
      ctrl: event.ctrlKey,
      alt: event.altKey,
      shift: event.shiftKey,
      win: event.metaKey,
      key,
    });
  }

  return (
    <div className="settings__category-hotkey">
      <label>
        {t('settings.profiles.hotkey.label')}
        <input
          readOnly
          value={hotkey === null ? '' : describeHotkey(hotkey)}
          placeholder={t('settings.profiles.hotkey.placeholder')}
          aria-describedby={taken ? 'hotkey-taken' : undefined}
          onKeyDown={record}
        />
      </label>
      <span className="settings__profile-buttons">
        <button
          type="button"
          className="btn-small btn-quiet"
          onClick={() => {
            onChange(suggestion);
          }}
        >
          {t('settings.profiles.hotkey.suggest')}
        </button>
        {hotkey !== null && (
          <button
            type="button"
            className="btn-small btn-quiet btn-danger"
            onClick={() => {
              onChange(null);
            }}
          >
            {t('settings.profiles.hotkey.remove')}
          </button>
        )}
      </span>
      {taken && (
        <p id="hotkey-taken" role="alert" className="settings__error">
          {t('settings.profiles.hotkey.taken')}
        </p>
      )}
    </div>
  );
}
