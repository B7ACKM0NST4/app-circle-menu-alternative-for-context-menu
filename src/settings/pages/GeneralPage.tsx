import { invoke } from '@tauri-apps/api/core';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { isLinux } from '../../platform.ts';
import {
  createDesktopShortcut,
  describeHotkey,
  desktopShortcutExists,
  hotkeyParts,
  isMouseKey,
  isSupportedKey,
  pressedKey,
  removeDesktopShortcut,
  TRIGGERS,
} from '../settings-api.ts';
import { LanguageOptions } from '../LanguageOptions.tsx';
import { MouseCombination } from '../MouseCombination.tsx';
import { HotkeySuggestions } from '../HotkeySuggestions.tsx';
import { DEFAULT_HOTKEY, hotkeySuggestions } from '../hotkey-suggestions.ts';
import { NativeTriggerOptions } from '../NativeTriggerOptions.tsx';
import { ChoiceCard } from '../ChoiceCard.tsx';
import { DesktopRightClickCard } from '../DesktopRightClickCard.tsx';
import { Icon } from '../Icon.tsx';
import { Section } from '../Section.tsx';
import { ShortcutPreview } from '../ShortcutPreview.tsx';
import { Slider } from '../Slider.tsx';
import { Toggle } from '../Toggle.tsx';
import { ConfirmDialog } from '../ConfirmDialog.tsx';
import {
  useDesktopRightClick,
  useMouseTriggers,
  useTriggerAvailable,
} from '../use-mouse-triggers.ts';
import type { PageProps } from './page-props.ts';

const MODIFIER_CODES = /^(Control|Alt|Shift|Meta)(Left|Right)$/;

/** Auslöser, Windows-Menü, Autostart und Beenden. */
export function GeneralPage({ settings, change }: PageProps) {
  const { t } = useTranslation();
  const [autostart, setAutostart] = useState(false);
  const [shortcut, setShortcut] = useState(false);
  const triggerAvailable = useTriggerAvailable();
  const mouseTriggers = useMouseTriggers();
  const desktopRightClick = useDesktopRightClick();
  const [askReset, setAskReset] = useState(false);

  useEffect(() => {
    void invoke<boolean>('autostart_enabled').then(setAutostart);
  }, []);

  // Auch die Frage oben im Fenster legt die Verknüpfung an, darum danach noch einmal nachsehen.
  useEffect(() => {
    void desktopShortcutExists().then(setShortcut);
  }, [settings.shortcutAsked]);

  // Der Haken zeigt, was wirklich auf dem Desktop liegt, nicht nur, was angeklickt wurde.
  function toggleShortcut(on: boolean) {
    void (on ? createDesktopShortcut() : removeDesktopShortcut())
      .then(desktopShortcutExists)
      .then(setShortcut);
  }

  function toggleAutostart(on: boolean) {
    setAutostart(on);
    void invoke('set_autostart', { on });
  }

  // Übernimmt Zusatztasten plus eine Taste oder Maustaste als neue Kombination.
  function storeHotkey(
    event: { ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean },
    key: string,
  ) {
    const hasModifier = event.ctrlKey || event.altKey || event.shiftKey || event.metaKey;
    if (!hasModifier) return;
    change({
      ...settings,
      trigger: 'hotkey',
      hotkey: {
        ctrl: event.ctrlKey,
        alt: event.altKey,
        shift: event.shiftKey,
        win: event.metaKey,
        key,
      },
    });
  }

  function recordKey(event: KeyboardEvent<HTMLInputElement>) {
    if (MODIFIER_CODES.test(event.code)) return;
    event.preventDefault();
    const key = pressedKey(event);
    if (isSupportedKey(key)) storeHotkey(event, key);
  }

  // Wechsel zwischen den beiden Arten der Tastenkombination. Eine Maustaste braucht mindestens eine
  // Zusatztaste, sonst wäre ein gewöhnlicher Klick der Auslöser; fehlt sie, kommt Strg dazu.
  function chooseHotkeyKind(withMouse: boolean) {
    const { hotkey } = settings;
    if (withMouse === isMouseKey(hotkey.key)) {
      change({ ...settings, trigger: 'hotkey' });
      return;
    }
    const hasModifier = hotkey.ctrl || hotkey.alt || hotkey.shift || hotkey.win;
    const next = withMouse
      ? { ...hotkey, ctrl: hotkey.ctrl || !hasModifier, key: 'MouseMiddle' }
      : { ...hotkey, key: 'Space' };
    change({ ...settings, trigger: 'hotkey', hotkey: next });
  }

  const withMouse = isMouseKey(settings.hotkey.key);
  const keyboardKind =
    triggerAvailable && (!mouseTriggers || (settings.trigger === 'hotkey' && !withMouse));
  const mouseKind = mouseTriggers && !keyboardKind && settings.trigger === 'hotkey';
  // Eine Kombination mit Maustaste, etwa aus einem Profil von Windows, ersetzt kde.rs genauso.
  const keyboardHotkey = withMouse ? DEFAULT_HOTKEY : settings.hotkey;
  const triggerKind = keyboardKind ? 'hotkey' : mouseKind ? 'hotkeyMouse' : settings.trigger;

  const triggerName = triggerAvailable
    ? t(`settings.choice.${triggerKind}.title`)
    : t('settings.status.noTrigger');

  return (
    <>
      <Section
        id="trigger"
        icon="mouse"
        title={t('settings.generalTabs.trigger')}
        hint={t('settings.cards.trigger.hint')}
        value={triggerName}
        first
      >
        {!triggerAvailable && <p className="note note--warn">{t('settings.noTrigger')}</p>}
        {triggerAvailable && !mouseTriggers && (
          <p className="note note--info">{t('settings.keyboardOnly')}</p>
        )}
        {mouseTriggers && (
          <fieldset className="choice-cards">
            <legend className="visually-hidden">{t('settings.trigger.legend')}</legend>
            {TRIGGERS.filter((kind) => kind !== 'hotkey').map((kind) => (
              <ChoiceCard
                key={kind}
                name="trigger"
                kind={kind}
                checked={settings.trigger === kind}
                onSelect={() => {
                  change({ ...settings, trigger: kind });
                }}
              />
            ))}
            <ChoiceCard
              name="trigger"
              kind="hotkey"
              checked={keyboardKind}
              onSelect={() => {
                chooseHotkeyKind(false);
              }}
            />
            <ChoiceCard
              name="trigger"
              kind="hotkeyMouse"
              checked={mouseKind}
              onSelect={() => {
                chooseHotkeyKind(true);
              }}
            />
          </fieldset>
        )}

        {mouseTriggers && settings.trigger === 'rightHold' && (
          <Slider
            label={t('settings.holdMs')}
            value={settings.holdMs}
            min={150}
            max={2000}
            step={50}
            unit="ms"
            onChange={(holdMs) => {
              change({ ...settings, holdMs });
            }}
          />
        )}

        {mouseKind && (
          <MouseCombination
            hotkey={settings.hotkey}
            taken={false}
            onChange={(hotkey) => {
              change({ ...settings, hotkey });
            }}
          />
        )}

        {keyboardKind && (
          <HotkeySuggestions
            suggestions={hotkeySuggestions(settings, !mouseTriggers)}
            hotkey={keyboardHotkey}
            onChoose={(hotkey) => {
              change({ ...settings, trigger: 'hotkey', hotkey });
            }}
          >
            {desktopRightClick && (
              <DesktopRightClickCard
                checked={settings.desktopRightClick}
                onChange={(on) => {
                  change({ ...settings, desktopRightClick: on });
                }}
              />
            )}
          </HotkeySuggestions>
        )}

        {keyboardKind && (
          <div className="expander__block">
            <label className="settings__field">
              {t('settings.hotkey')}
              <input
                type="text"
                readOnly
                value={describeHotkey(keyboardHotkey)}
                onKeyDown={recordKey}
                aria-describedby="hotkey-hint"
              />
              <small id="hotkey-hint">
                <Trans
                  i18nKey={mouseTriggers ? 'settings.hotkeyHint' : 'settings.hotkeyHintKeys'}
                  components={{ mod: <kbd className="hotkey__modifier" /> }}
                />
              </small>
            </label>
            <p className="settings__hotkey-preview" aria-hidden="true">
              {hotkeyParts(keyboardHotkey).map((part, index) => (
                <span key={part.label}>
                  {index > 0 && ' + '}
                  {part.modifier ? (
                    <kbd className="hotkey__modifier">{part.label}</kbd>
                  ) : (
                    part.label
                  )}
                </span>
              ))}
            </p>
          </div>
        )}
      </Section>

      <Section
        id="language"
        icon="globe"
        title={t('settings.language.title')}
        hint={t('settings.language.hint')}
        value={t(`settings.language.${settings.language}.title`)}
      >
        <LanguageOptions settings={settings} change={change} />
      </Section>

      {mouseTriggers && (
        <Section
          id="windows"
          icon={isLinux ? 'mouse' : 'windows'}
          title={t('settings.cards.windows.title')}
          hint={t('settings.cards.windows.hint')}
          value={t(`settings.choice.${settings.nativeTrigger}.title`)}
        >
          <NativeTriggerOptions settings={settings} change={change} />
        </Section>
      )}

      <Section id="start" icon="power" title={t('settings.generalTabs.start')}>
        <Toggle label={t('settings.autostart')} checked={autostart} onChange={toggleAutostart} />
        <Toggle label={t('shortcut.option')} checked={shortcut} onChange={toggleShortcut} />
        {shortcut && <ShortcutPreview />}
        <p className="note note--info">{t('settings.adminNote')}</p>
        <div className="row">
          <button
            type="button"
            className="btn-danger"
            onClick={() => {
              void invoke('quit_app');
            }}
          >
            <Icon name="power" />
            {t('settings.quit')}
          </button>
        </div>
      </Section>

      <Section
        id="cards"
        icon="apps"
        title={t('settings.sections.title')}
        hint={t('settings.sections.hint')}
      >
        <Toggle
          label={t('settings.sections.multiple')}
          checked={settings.multipleSections}
          onChange={(multipleSections) => {
            change({ ...settings, multipleSections });
          }}
        />
      </Section>

      <Section
        id="reset"
        icon="gear"
        title={t('settings.reset.title')}
        hint={t('settings.reset.hint')}
      >
        <div className="row">
          <button
            type="button"
            className="btn-danger"
            onClick={() => {
              setAskReset(true);
            }}
          >
            {t('settings.reset.button')}
          </button>
        </div>
      </Section>
      <ConfirmDialog
        question={
          askReset ? { title: t('settings.reset.title'), text: t('settings.reset.question') } : null
        }
        confirmLabel={t('settings.reset.button')}
        onAnswer={(confirmed) => {
          setAskReset(false);
          if (confirmed) void invoke('reset_settings');
        }}
      />
    </>
  );
}
