import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { RingLook } from '../pie-menu/PieMenu.tsx';
import { CommitColorInput } from './CommitColorInput.tsx';
import { Segmented } from './Segmented.tsx';
import { RING_TEXTS } from './settings-api.ts';
import { Slider } from './Slider.tsx';
import { Toggle } from './Toggle.tsx';
import { ringLookOf } from './ring-look.ts';

interface Props {
  readonly look: RingLook;
  readonly onChange: (look: RingLook) => void;
  // Bild über den Reglern und Satz darunter, passend zum Ring, um den es geht.
  readonly preview: ReactNode;
  readonly hint: string;
}

/** Wo, wie groß und in welcher Farbe die Namen in einem Ring stehen, mit Bild darüber. */
export function RingTextSettings({ look, onChange, preview, hint }: Props) {
  const { t } = useTranslation();
  // „Aussehen“ reicht alle Einstellungen herein; weiter gehen nur die Felder des Rings.
  const set = (part: Partial<RingLook>) => {
    onChange({ ...ringLookOf(look), ...part });
  };
  return (
    <div className="settings__stack">
      {preview}

      <Segmented
        label={t('settings.ringText.legend')}
        options={RING_TEXTS.map((value) => ({ value, title: t(`settings.ringText.${value}`) }))}
        selected={look.ringText}
        onSelect={(ringText) => {
          set({ ringText });
        }}
      />
      <p className="settings__note">{hint}</p>
      <Toggle
        label={t('settings.ringText.ownColor')}
        checked={Boolean(look.textColor)}
        onChange={(own) => {
          set({ textColor: own ? '#ffffff' : '' });
        }}
      />
      {Boolean(look.textColor) && (
        <CommitColorInput
          value={look.textColor}
          label={t('settings.ringText.pickColor')}
          onCommit={(textColor) => {
            set({ textColor });
          }}
        />
      )}
      {look.ringText !== 'inside' && (
        <>
          <Toggle
            label={t('settings.ringText.outline')}
            checked={look.textOutline}
            onChange={(textOutline) => {
              set({ textOutline });
            }}
          />
          <Segmented
            label={t('settings.ringText.sizeLegend')}
            options={[
              { value: 'fixed', title: t('settings.ringText.sizeFixed') },
              { value: 'fit', title: t('settings.ringText.sizeFit') },
            ]}
            selected={look.ringTextFit ? 'fit' : 'fixed'}
            onSelect={(size) => {
              set({ ringTextFit: size === 'fit' });
            }}
          />
          {!look.ringTextFit && (
            <Slider
              label={t('settings.ringText.sizeLegend')}
              value={look.ringTextSize}
              min={7}
              max={18}
              unit="px"
              onChange={(ringTextSize) => {
                set({ ringTextSize });
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
