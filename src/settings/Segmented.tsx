import { moveRadioSelection } from './radio-keys.ts';
interface SegmentedProps<Value extends string> {
  readonly label: string;
  readonly options: readonly { readonly value: Value; readonly title: string }[];
  readonly selected: Value;
  readonly onSelect: (value: Value) => void;
}

/** Umschaltleiste: genau eine Schaltfläche ist gewählt. */
export function Segmented<Value extends string>({
  label,
  options,
  selected,
  onSelect,
}: SegmentedProps<Value>) {
  return (
    <div className="segmented" role="radiogroup" onKeyDown={moveRadioSelection} aria-label={label}>
      {options.map(({ value, title }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={value === selected}
          onClick={() => {
            onSelect(value);
          }}
        >
          {title}
        </button>
      ))}
    </div>
  );
}
