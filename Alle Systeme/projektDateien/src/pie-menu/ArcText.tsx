import { useId, type CSSProperties } from 'react';
import { arcTextPath, fitFontSize } from './pie-geometry.ts';
import type { RingText } from './PieMenu.tsx';

/** Die Lagen, bei denen der Text als Bogen läuft. */
export type ArcMode = Exclude<RingText, 'inside'>;

/** Wie ein Kreis seine Texte zeigt. */
export interface ArcSetting {
  readonly mode: RingText;
  // Feste Schriftgröße in Pixeln oder, mit `fit`, passend zur Breite des Feldes.
  readonly size: number;
  readonly fit: boolean;
}

/** Radius der Grundlinie oben im Kreis; `inner` und `outer` sind die Ränder des Kreises. */
export function arcBaseline(mode: ArcMode, inner: number, outer: number): number {
  return { arc: outer + 9, buttonOuter: outer - 13, buttonInner: inner + 9 }[mode];
}

interface ArcTextProps {
  readonly label: string;
  readonly index: number;
  // Kantenlänge des Kreises, zu dem der Bogen gehört.
  readonly pieSize: number;
  readonly midDeg: number;
  readonly baseline: number;
  readonly fontSize: number;
  // Unter 1 biegt sich der Text stärker als der Kreis.
  readonly bend?: number | undefined;
}

/** Name eines Feldes als Bogen. Liegt außerhalb des Buttons, sonst schnitte dessen Zuschnitt ihn ab. */
export function ArcText({ label, index, pieSize, midDeg, baseline, fontSize, bend }: ArcTextProps) {
  const pathId = useId();
  const half = pieSize / 2;
  return (
    <svg
      className="pie-menu__arc"
      viewBox={`${String(-half)} ${String(-half)} ${String(pieSize)} ${String(pieSize)}`}
      aria-hidden="true"
      style={{ '--i': index, '--arc-size': `${String(fontSize)}px` } as CSSProperties}
    >
      <defs>
        <path id={pathId} d={arcTextPath(midDeg, baseline, bend)} />
      </defs>
      <text>
        <textPath href={`#${pathId}`} startOffset="50%" textAnchor="middle">
          {/* Ein Umbruch, etwa in „Text-Dokument“, ist nur für den Text im Feld gedacht. */}
          {label.replace('-\n', '-')}
        </textPath>
      </text>
    </svg>
  );
}

/** Die gewünschte Schriftgröße, bei Bedarf passend zur Breite des Feldes. */
export function arcFontSize(
  label: string,
  { size, fit }: ArcSetting,
  baseline: number,
  sliceDeg: number,
): number {
  return fit ? fitFontSize(label, baseline, sliceDeg) : size;
}

/** Kennzeichnet einen Ring mit eigener Schriftfarbe oder ohne den Rand um die Schrift. */
export function textLook(color: string, outline: boolean) {
  return {
    'data-text-color': color === '' ? undefined : '',
    'data-outline': outline ? undefined : 'off',
    style: (color === '' ? {} : { '--pie-text-color': color }) as CSSProperties,
  };
}
