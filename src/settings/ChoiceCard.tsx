import { useTranslation } from 'react-i18next';
import { TriggerPreview, type TriggerKind } from './TriggerPreview.tsx';

interface ChoiceCardProps {
  readonly name: string;
  readonly kind: TriggerKind;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onSelect: () => void;
}

/** Auswahlkarte für einen Auslöser: Bild, Name und ein kurzer Satz dazu. */
export function ChoiceCard({ name, kind, checked, disabled = false, onSelect }: ChoiceCardProps) {
  const { t } = useTranslation();
  return (
    <label className="choice-card" title={t(`settings.choice.${kind}.note`)}>
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onSelect} />
      <TriggerPreview kind={kind} />
      <span className="row-text">
        <span className="row-label">{t(`settings.choice.${kind}.title`)}</span>
        <span className="row-hint">{t(`settings.choice.${kind}.note`)}</span>
      </span>
    </label>
  );
}
