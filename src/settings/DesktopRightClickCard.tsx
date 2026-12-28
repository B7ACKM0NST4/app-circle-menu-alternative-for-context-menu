import { useTranslation } from 'react-i18next';

interface DesktopRightClickCardProps {
  readonly checked: boolean;
  readonly onChange: (on: boolean) => void;
}

/**
 * Der Rechtsklick auf den Desktop als Vorschlag neben den Tastenkombinationen. Er gilt zusätzlich zu
 * ihnen, denn in Dolphin und anderen Programmen geht nur die Kombination; darum ein Kontrollkästchen.
 */
export function DesktopRightClickCard({ checked, onChange }: DesktopRightClickCardProps) {
  const { t } = useTranslation();
  return (
    <label className="choice-card">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      <span className="row-text">
        <span className="row-label">{t('settings.desktopRightClick.option')}</span>
        <span className="row-hint">{t('settings.desktopRightClick.hint')}</span>
      </span>
    </label>
  );
}
