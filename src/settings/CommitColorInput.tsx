import { useEffect, useRef, useState } from 'react';

interface Props {
  readonly value: string;
  readonly label: string;
  // Wird erst aufgerufen, wenn die Auswahl bestätigt ist, nicht beim Ziehen im Farbfeld.
  readonly onCommit: (color: string) => void;
}

/**
 * Farbwähler, der nur die bestätigte Farbe meldet. Das React-`onChange` feuert bei jedem Zug im
 * Farbfeld, das native `change` erst beim Schließen. Sonst würde jede überfahrene Farbe
 * gespeichert und in die Liste der benutzten Farben geschrieben.
 */
export function CommitColorInput({ value, label, onCommit }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(value);
  const commit = useRef(onCommit);

  useEffect(() => {
    commit.current = onCommit;
  });

  // Ändert sich der gespeicherte Wert von außen, zeigt das Feld ihn wieder.
  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    const input = ref.current;
    if (input === null) return undefined;
    const onChange = () => {
      commit.current(input.value);
    };
    input.addEventListener('change', onChange);
    return () => {
      input.removeEventListener('change', onChange);
    };
  }, []);

  return (
    <input
      ref={ref}
      type="color"
      value={draft}
      aria-label={label}
      title={label}
      onChange={(event) => {
        setDraft(event.target.value);
      }}
    />
  );
}
