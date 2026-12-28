import { useTranslation } from 'react-i18next';
import { describeHotkey, MOUSE_OPTIONS, type Hotkey } from './settings-api.ts';

type Modifier = 'ctrl' | 'alt' | 'shift' | 'win';

const MODIFIERS: readonly Modifier[] = ['ctrl', 'alt', 'shift', 'win'];

interface Props {
  readonly hotkey: Hotkey;
  // Steht schon beim ersten Auslöser?
  readonly taken: boolean;
  readonly onChange: (hotkey: Hotkey) => void;
}

/** Wählt Zusatztaste(n) und eine Maustaste; ohne Zusatztaste wäre jeder gewöhnliche Klick der Auslöser. */
export function MouseCombination({ hotkey, taken, onChange }: Props) {
  const { t } = useTranslation();
  const none = !MODIFIERS.some((modifier) => hotkey[modifier]);
  // Die letzte Zusatztaste lässt sich nicht abwählen: Ohne sie wäre jeder gewöhnliche Klick der Auslöser.
  const change = (next: Hotkey) => {
    if (MODIFIERS.some((modifier) => next[modifier])) onChange(next);
  };

  return (
    <div className="settings__mouse-combination">
      <fieldset>
        <legend>{t('settings.mouseCombination.modifiers')}</legend>
        {MODIFIERS.map((modifier) => (
          <label key={modifier} className="settings__option">
            <input
              type="checkbox"
              checked={hotkey[modifier]}
              onChange={(event) => {
                change({ ...hotkey, [modifier]: event.target.checked });
              }}
            />
            {t(`settings.mouseCombination.${modifier}`)}
          </label>
        ))}
      </fieldset>
      <label className="settings__field">
        {t('settings.mouseCombination.button')}
        <select
          value={hotkey.key}
          onChange={(event) => {
            change({ ...hotkey, key: event.target.value });
          }}
        >
          {MOUSE_OPTIONS.map((option) => (
            <option key={option.key} value={option.key}>
              {option.name}
            </option>
          ))}
        </select>
      </label>
      <p className="settings__hotkey-preview">{describeHotkey(hotkey)}</p>
      {none && (
        <p role="alert" className="settings__error">
          {t('settings.mouseCombination.needModifier')}
        </p>
      )}
      {taken && (
        <p role="alert" className="settings__error">
          {t('settings.profiles.hotkey.taken')}
        </p>
      )}
    </div>
  );
}
