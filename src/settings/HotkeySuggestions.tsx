import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { HotkeySuggestion } from './hotkey-suggestions.ts';
import { hotkeyParts, sameHotkey, type Hotkey } from './settings-api.ts';

interface HotkeySuggestionsProps {
  readonly suggestions: readonly HotkeySuggestion[];
  readonly hotkey: Hotkey;
  readonly onChoose: (hotkey: Hotkey) => void;
  /** Weitere Karten vor den Kombinationen. */
  readonly children?: ReactNode;
}

/** Fertige Tastenkombinationen zum Anklicken. Eine eigene tippt man in das Feld darunter. */
export function HotkeySuggestions({
  suggestions,
  hotkey,
  onChoose,
  children,
}: HotkeySuggestionsProps) {
  const { t } = useTranslation();
  return (
    <fieldset className="choice-cards">
      <legend className="settings__suggestions-title">{t('settings.suggestions.legend')}</legend>
      {children}
      {suggestions.map((suggestion) => (
        <label key={suggestion.id} className="choice-card">
          <input
            type="radio"
            name="hotkey-suggestion"
            checked={sameHotkey(suggestion.hotkey, hotkey)}
            onChange={() => {
              onChoose(suggestion.hotkey);
            }}
          />
          <span className="row-text">
            <span className="row-label">
              {hotkeyParts(suggestion.hotkey).map((part, index) => (
                <span key={part.label}>
                  {index > 0 && ' + '}
                  <kbd className={part.modifier ? 'hotkey__modifier' : undefined}>{part.label}</kbd>
                </span>
              ))}
            </span>
            <span className="row-hint">{t(`settings.suggestions.${suggestion.id}`)}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
