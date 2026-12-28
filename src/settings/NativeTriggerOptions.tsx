import { useTranslation } from 'react-i18next';
import { CategoryHotkey } from './CategoryHotkey.tsx';
import { ChoiceCard } from './ChoiceCard.tsx';
import { MouseCombination } from './MouseCombination.tsx';
import { sameHotkey, type Hotkey, type NativeTrigger, type Settings } from './settings-api.ts';

const CHOICES: readonly NativeTrigger[] = [
  'none',
  'middleButton',
  'xButton1',
  'xButton2',
  'hotkey',
  'hotkeyMouse',
];

// Vorschlag für die Tastenkombination: Strg + Umschalt + Leertaste.
const SUGGESTION: Hotkey = { ctrl: true, alt: false, shift: true, win: false, key: 'Space' };

interface Props {
  readonly settings: Settings;
  readonly change: (next: Settings) => void;
}

/** Wählt einen zweiten Auslöser, der das originale Windows-Menü öffnet; er darf nicht der erste sein. */
export function NativeTriggerOptions({ settings, change }: Props) {
  const { t } = useTranslation();

  // Maustasten, die schon die Torte öffnen, sind für das Windows-Menü gesperrt.
  // Zwei Tastenkombinationen dürfen nebeneinander bestehen, solange sie verschieden sind.
  const taken = (choice: NativeTrigger) =>
    choice !== 'hotkey' && choice !== 'hotkeyMouse' && choice === settings.trigger;
  const sameAsMain =
    settings.trigger === 'hotkey' && sameHotkey(settings.hotkey, settings.nativeHotkey);
  const mouseSameAsMain =
    settings.trigger === 'hotkey' && sameHotkey(settings.hotkey, settings.nativeMouseHotkey);

  return (
    <>
      <fieldset className="choice-cards">
        <legend className="visually-hidden">{t('settings.native.legend')}</legend>
        {CHOICES.map((choice) => (
          <ChoiceCard
            key={choice}
            name="native-trigger"
            kind={choice}
            checked={settings.nativeTrigger === choice}
            disabled={taken(choice)}
            onSelect={() => {
              change({ ...settings, nativeTrigger: choice });
            }}
          />
        ))}
      </fieldset>
      {settings.nativeTrigger === 'hotkey' && (
        <CategoryHotkey
          hotkey={settings.nativeHotkey}
          suggestion={SUGGESTION}
          taken={sameAsMain}
          onChange={(hotkey) => {
            change(
              hotkey === null
                ? { ...settings, nativeTrigger: 'none' }
                : { ...settings, nativeHotkey: hotkey },
            );
          }}
        />
      )}
      {settings.nativeTrigger === 'hotkeyMouse' && (
        <MouseCombination
          hotkey={settings.nativeMouseHotkey}
          taken={mouseSameAsMain}
          onChange={(hotkey) => {
            change({ ...settings, nativeMouseHotkey: hotkey });
          }}
        />
      )}
    </>
  );
}
