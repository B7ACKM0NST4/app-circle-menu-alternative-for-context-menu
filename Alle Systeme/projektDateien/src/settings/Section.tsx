import { createContext, useContext, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon.tsx';

/** Kennung der Karte, die die Suche angesteuert hat; `null` heißt: keine bestimmte. */
export const TargetSection = createContext<string | null>(null);

/** Dürfen mehrere Karten gleichzeitig offen sein? Sonst ist immer nur eine offen. */
export const MultipleSections = createContext(false);

interface SectionProps {
  readonly id: string;
  readonly icon: IconName;
  readonly title: string;
  readonly hint?: string;
  // Aktueller Wert rechts in der Kartenzeile, damit man ihn ohne Aufklappen sieht.
  readonly value?: string;
  // Die erste Karte einer Seite ist beim Öffnen der Seite offen.
  readonly first?: boolean;
  // Ausgegraut: Die Karte bleibt zu, der Hinweis sagt, was fehlt.
  readonly disabled?: boolean;
  readonly children: ReactNode;
}

// Bei mehreren offenen Karten: welche man geöffnet hat, damit sie beim Seitenwechsel offen bleiben.
const opened = new Set<string>();

/** Aufklappbare Karte. Mit gemeinsamem `name` ist auf einer Seite immer nur eine offen. */
export function Section({
  id,
  icon,
  title,
  hint,
  value,
  first = false,
  disabled = false,
  children,
}: SectionProps) {
  const target = useContext(TargetSection);
  const multiple = useContext(MultipleSections);
  const [open, setOpen] = useState(() => {
    if (target !== null) return target === id;
    return multiple ? opened.has(id) : first;
  });
  const [wasMultiple, setWasMultiple] = useState(multiple);

  // Zurück auf „nur eine“: Offen bleibt die Karte mit dem Schalter.
  if (multiple !== wasMultiple) {
    setWasMultiple(multiple);
    if (!multiple) setOpen(id === 'cards');
  }

  return (
    <details
      className="expander"
      name={multiple ? undefined : 'sections'}
      data-section={id}
      open={open && !disabled}
      data-disabled={disabled ? '' : undefined}
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
        if (event.currentTarget.open) opened.add(id);
        else opened.delete(id);
      }}
    >
      <summary
        aria-disabled={disabled || undefined}
        onClick={(event) => {
          if (disabled) event.preventDefault();
        }}
      >
        <Icon name={icon} />
        <span className="row-text">
          <span className="row-label">{title}</span>
          {hint !== undefined && <span className="row-hint">{hint}</span>}
        </span>
        {value !== undefined && <span className="expander__value">{value}</span>}
        <Icon name="chevronDown" className="expander__chevron" />
      </summary>
      <div className="expander__body">{children}</div>
    </details>
  );
}
