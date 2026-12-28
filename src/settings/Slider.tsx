import type { CSSProperties } from 'react';

interface SliderProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly unit: string;
  readonly onChange: (value: number) => void;
}

/** Zeile mit Regler rechts und dem aktuellen Wert daneben. */
export function Slider({ label, value, min, max, step = 1, unit, onChange }: SliderProps) {
  // Der gefüllte Teil der Spur zeigt den Wert auch ohne auf die Zahl zu schauen.
  const style = { '--fill': `${String(((value - min) / (max - min)) * 100)}%` } as CSSProperties;
  return (
    <label className="row">
      <span className="row-text row-label">{label}</span>
      <span className="slider">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          style={style}
          onChange={(event) => {
            onChange(Number(event.target.value));
          }}
        />
        <output>{`${String(value)} ${unit}`}</output>
      </span>
    </label>
  );
}
