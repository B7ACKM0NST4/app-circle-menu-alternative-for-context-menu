import { useTranslation } from 'react-i18next';
import { arcTextPath, fitFontSize } from '../pie-menu/pie-geometry.ts';
import type { RingText } from '../pie-menu/PieMenu.tsx';

interface Props {
  readonly mode: RingText;
  readonly size: number;
  readonly fit: boolean;
  // Größe der Symbole in Prozent, damit das Bild sie mitzeigt.
  readonly iconSize: number;
}

// Das Bild ist die echte Geometrie des Außenrings (Innenradius 138, Außenradius 210), verkleinert.
const SCALE = 0.6;
const CENTER = { x: 160, y: 205 };
const RING = { inner: 138 * SCALE, outer: 210 * SCALE };
const BASELINE: Record<RingText, number> = {
  arc: 215,
  buttonOuter: 197,
  buttonInner: 147,
  inside: 0,
};
const SAMPLES = [
  { label: 'Terminal', mid: -36 },
  { label: 'Bitwig Studio', mid: 0 },
  { label: 'Firefox', mid: 36 },
];
const SLICE_DEG = 34;

function point(radius: number, deg: number): string {
  const rad = (deg * Math.PI) / 180;
  return `${(radius * Math.sin(rad)).toFixed(1)} ${(-radius * Math.cos(rad)).toFixed(1)}`;
}

// Ein Stück des Außenrings als Kreisring-Ausschnitt.
function sliceShape(mid: number): string {
  const from = mid - SLICE_DEG / 2;
  const to = mid + SLICE_DEG / 2;
  const { inner, outer } = RING;
  return [
    `M ${point(outer, from)}`,
    `A ${String(outer)} ${String(outer)} 0 0 1 ${point(outer, to)}`,
    `L ${point(inner, to)}`,
    `A ${String(inner)} ${String(inner)} 0 0 0 ${point(inner, from)}`,
    'Z',
  ].join(' ');
}

/** Bild zur Einstellung „Text im Außenring“: drei Button mit dem gewählten Textplatz. */
export function RingTextPreview({ mode, size, fit, iconSize }: Props) {
  const icon = 14 * (iconSize / 100);
  const { t } = useTranslation();
  const iconRadius = (RING.inner + RING.outer) / 2;
  return (
    <svg
      className="ring-text-preview"
      viewBox="0 0 320 215"
      role="img"
      aria-label={t('settings.ringText.preview')}
    >
      <g transform={`translate(${String(CENTER.x)} ${String(CENTER.y)})`}>
        <circle r={78 * SCALE + 20} className="ring-text-preview__core" />
        {SAMPLES.map(({ label, mid }, index) => {
          const fontSize = (fit ? fitFontSize(label, BASELINE[mode], SLICE_DEG) : size) * SCALE;
          const [iconX, iconY] = point(iconRadius, mid).split(' ');
          return (
            <g key={label}>
              <path d={sliceShape(mid)} className="ring-text-preview__slice" />
              <rect
                x={Number(iconX) - icon / 2}
                y={Number(iconY) - (mode === 'inside' ? icon : icon / 2)}
                width={icon}
                height={icon}
                rx={3}
                className="ring-text-preview__icon"
              />
              {mode === 'inside' ? (
                <text
                  x={Number(iconX)}
                  y={Number(iconY) + 12}
                  textAnchor="middle"
                  fontSize={fontSize + 1}
                  className="ring-text-preview__text"
                >
                  {label}
                </text>
              ) : (
                <>
                  <defs>
                    <path
                      id={`ring-text-preview-${String(index)}`}
                      d={arcTextPath(mid, BASELINE[mode] * SCALE)}
                    />
                  </defs>
                  <text fontSize={fontSize} className="ring-text-preview__text">
                    <textPath
                      href={`#ring-text-preview-${String(index)}`}
                      startOffset="50%"
                      textAnchor="middle"
                    >
                      {label}
                    </textPath>
                  </text>
                </>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
