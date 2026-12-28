import { useTranslation } from 'react-i18next';

interface ToggleProps {
  readonly label: string;
  readonly hint?: string;
  readonly checked: boolean;
  readonly onChange: (on: boolean) => void;
}

/** Zeile mit Schalter wie in den Windows-Einstellungen, mit „Ein“ oder „Aus“ daneben. */
export function Toggle({ label, hint, checked, onChange }: ToggleProps) {
  const { t } = useTranslation();
  return (
    <label className="row">
      <span className="row-text">
        <span className="row-label">{label}</span>
        {hint !== undefined && <span className="row-hint">{hint}</span>}
      </span>
      <span className="switch__text" aria-hidden="true">
        {t(checked ? 'settings.on' : 'settings.off')}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="switch"
        aria-label={label}
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
    </label>
  );
}
