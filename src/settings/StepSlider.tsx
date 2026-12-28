import type { CSSProperties } from 'react';

interface StepSliderProps {
  readonly label: string;
  // Die Rastpunkte, aufsteigend und in gleichen Abständen.
  readonly stops: readonly number[];
  // Der tatsächliche Wert; er darf zwischen zwei Rastpunkten liegen.
  readonly value: number;
  readonly unit: string;
  readonly onChange: (stop: number) => void;
}

function nearestIndex(stops: readonly number[], value: number): number {
  const distances = stops.map((stop) => Math.abs(stop - value));
  return distances.indexOf(Math.min(...distances));
}

/** Regler über die ganze Breite, der an festen Punkten einrastet; darunter stehen ihre Werte. */
export function StepSlider({ label, stops, value, unit, onChange }: StepSliderProps) {
  const index = nearestIndex(stops, value);
  const last = stops.length - 1;
  const text = `${String(value)} ${unit}`;
  return (
    <label className="row step-slider">
      <span className="row-label">{label}</span>
      <output>{text}</output>
      <span className="slider step-slider__track">
        <input
          type="range"
          min={0}
          max={last}
          value={index}
          aria-valuetext={text}
          style={{ '--fill': `${String((index / last) * 100)}%` } as CSSProperties}
          onChange={(event) => {
            const stop = stops[Number(event.target.value)];
            if (stop !== undefined) onChange(stop);
          }}
        />
      </span>
      <span className="step-slider__stops" aria-hidden="true">
        {stops.map((stop, position) => (
          <span key={stop} style={{ '--at': position / last } as CSSProperties}>
            {stop}
          </span>
        ))}
      </span>
    </label>
  );
}
