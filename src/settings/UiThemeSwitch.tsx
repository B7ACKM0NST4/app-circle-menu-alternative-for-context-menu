import { moveRadioSelection } from './radio-keys.ts';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from './Icon.tsx';
import type { Settings } from './settings-api.ts';

const CHOICES: readonly { value: Settings['uiTheme']; icon: IconName }[] = [
  { value: 'auto', icon: 'desktop' },
  { value: 'light', icon: 'sun' },
  { value: 'dark', icon: 'moon' },
];

interface Props {
  readonly value: Settings['uiTheme'];
  readonly onChange: (value: Settings['uiTheme']) => void;
}

/** Schalter unter dem Logo: Aussehen dieses Fensters, unabhängig vom Theme des Circle Menus. */
export function UiThemeSwitch({ value, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <div
      className="ui-theme"
      role="radiogroup"
      onKeyDown={moveRadioSelection}
      aria-label={t('settings.uiTheme.label')}
    >
      {CHOICES.map((choice) => (
        <button
          key={choice.value}
          type="button"
          role="radio"
          aria-checked={value === choice.value}
          title={choice.value === 'auto' ? t('settings.uiTheme.autoHint') : undefined}
          onClick={() => {
            onChange(choice.value);
          }}
        >
          <Icon name={choice.icon} />
          {t(`settings.uiTheme.${choice.value}`)}
        </button>
      ))}
    </div>
  );
}
