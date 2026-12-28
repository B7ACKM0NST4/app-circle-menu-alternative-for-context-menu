import type { ReactNode } from 'react';

interface ChoiceGroupProps<Value extends string> {
  readonly legend: string;
  readonly name: string;
  readonly values: readonly Value[];
  readonly selected: Value;
  readonly labelOf: (value: Value) => string;
  readonly onSelect: (value: Value) => void;
  // Kleines Bild rechts neben dem Kasten, das die Wirkung der Wahl zeigt.
  readonly example?: ReactNode;
  readonly hint?: ReactNode;
}

/** Eine Auswahl aus Optionen als Kasten, mit einem Beispielbild rechts daneben. */
export function ChoiceGroup<Value extends string>({
  legend,
  name,
  values,
  selected,
  labelOf,
  onSelect,
  example,
  hint,
}: ChoiceGroupProps<Value>) {
  return (
    <div className="settings__choice-row">
      <fieldset>
        <legend>{legend}</legend>
        {values.map((value) => (
          <label key={value} className="settings__option">
            <input
              type="radio"
              name={name}
              checked={selected === value}
              onChange={() => {
                onSelect(value);
              }}
            />
            {labelOf(value)}
          </label>
        ))}
        {hint !== undefined && <div className="settings__note">{hint}</div>}
      </fieldset>
      {example}
    </div>
  );
}
