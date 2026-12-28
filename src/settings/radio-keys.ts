import type { KeyboardEvent } from 'react';

const STEPS: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * Macht aus Schaltflächen mit `role="radio"` eine bedienbare Gruppe: Die Pfeiltasten wählen die
 * nächste oder vorige, am Ende geht es vorn weiter. Gehört an das Element mit `role="radiogroup"`.
 */
export function moveRadioSelection(event: KeyboardEvent<HTMLElement>) {
  const step = STEPS[event.key];
  if (step === undefined) return;
  const radios = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const current = radios.findIndex((radio) => radio === event.target);
  if (current < 0) return;
  // Sonst würde die Seite mitrollen.
  event.preventDefault();
  const next = radios[(current + step + radios.length) % radios.length];
  next?.focus();
  next?.click();
}
