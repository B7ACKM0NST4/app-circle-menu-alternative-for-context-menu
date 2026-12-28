import { useTranslation } from 'react-i18next';
import { Segmented } from './Segmented.tsx';
import type { Settings } from './settings-api.ts';

const KINDS = ['submenu', 'flat'] as const;
const POSITIONS = ['top', 'bottom'] as const;

interface TrayMenuOptionsProps {
  readonly settings: Settings;
  readonly change: (next: Settings) => void;
}

interface PreviewRow {
  readonly text: string;
  readonly mark: string;
  readonly category: boolean;
  // Einträge eines aufgeklappten Untermenüs; leer bei normalen Zeilen.
  readonly children?: readonly string[];
}

/** Wählt, wie die Profilkategorien im Rechtsklickmenü des Trays erscheinen, mit Vorschaubild. */
export function TrayMenuOptions({ settings, change }: TrayMenuOptionsProps) {
  const { t } = useTranslation();

  const names = [
    t('settings.tray.sampleFirst'),
    t('settings.tray.sampleSecond'),
    t('settings.tray.sampleThird'),
    t('settings.tray.sampleFourth'),
    t('settings.tray.sampleFifth'),
  ];
  // Im Untermenü stehen dieselben Namen wie bei „direkt“, nur eingerückt unter einer Überschrift.
  const categories: PreviewRow[] =
    settings.trayCategoryMenu === 'submenu'
      ? [{ text: t('settings.tray.sampleSubmenu'), mark: '▾', category: true, children: names }]
      : names.map((text, index) => ({ text, mark: index === 0 ? '✓' : '', category: true }));
  const fixed: PreviewRow[] = [
    { text: t('settings.tray.sampleSettings'), mark: '', category: false },
    { text: t('settings.tray.sampleQuit'), mark: '', category: false },
  ];
  const rows =
    settings.trayCategoryPosition === 'top' ? [...categories, ...fixed] : [...fixed, ...categories];

  return (
    <div className="expander__block">
      <div className="tray-options">
        <div>
          <p className="settings__note">{t('settings.tray.menuHint')}</p>
          <Segmented
            label={t('settings.tray.menuHint')}
            options={KINDS.map((value) => ({ value, title: t(`settings.tray.${value}`) }))}
            selected={settings.trayCategoryMenu}
            onSelect={(trayCategoryMenu) => {
              change({ ...settings, trayCategoryMenu });
            }}
          />
          <p className="settings__note">{t('settings.tray.positionHint')}</p>
          <Segmented
            label={t('settings.tray.positionHint')}
            options={POSITIONS.map((value) => ({ value, title: t(`settings.tray.${value}`) }))}
            selected={settings.trayCategoryPosition}
            onSelect={(trayCategoryPosition) => {
              change({ ...settings, trayCategoryPosition });
            }}
          />
        </div>
        <ul className="tray-preview" aria-label={t('settings.tray.preview')}>
          {rows.map((row, index) => (
            // Eine Trennlinie liegt dort, wo Kategorien und feste Einträge aneinanderstoßen.
            <li
              key={row.text}
              data-divider={index < rows.length - 1 && row.category !== rows[index + 1]?.category}
              data-category={row.category}
            >
              <div className="tray-preview__line">
                <span>{row.text}</span>
                <span aria-hidden="true">{row.mark}</span>
              </div>
              {row.children && (
                <ul className="tray-preview__sub">
                  {row.children.map((child, childIndex) => (
                    <li key={child}>
                      <span>{child}</span>
                      <span aria-hidden="true">{childIndex === 0 ? '✓' : ''}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
