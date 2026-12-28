import { useTranslation } from 'react-i18next';
import { isLinux } from '../platform.ts';

type ExampleKind = 'system' | 'other';

// Festes Beispielbild; die Farben kommen aus dem Theme, die Symbole sind solide Flächen.
const WINDOW_WIDTH = 220;
const WINDOW_HEIGHT = 130;

/** Die Torte als Vorschau: vier Stücke und eine Mitte, gefüllt wie die echte. */
function MiniPieGlyph({ x, y }: { readonly x: number; readonly y: number }) {
  const radius = 30;
  const core = 9;
  const wedge = (start: number) => {
    const a0 = ((start - 90) * Math.PI) / 180;
    const a1 = ((start + 90 - 90) * Math.PI) / 180;
    const p = (angle: number, r: number) =>
      `${(x + r * Math.cos(angle)).toFixed(1)} ${(y + r * Math.sin(angle)).toFixed(1)}`;
    return `M${p(a0, core)}L${p(a0, radius)}A${String(radius)} ${String(radius)} 0 0 1 ${p(a1, radius)}L${p(a1, core)}A${String(core)} ${String(core)} 0 0 0 ${p(a0, core)}Z`;
  };
  return (
    <g stroke="var(--color-background)" strokeWidth="2">
      {[0, 90, 180, 270].map((start, index) => (
        <path
          key={start}
          d={wedge(start)}
          fill="var(--color-accent)"
          opacity={index === 1 ? 1 : 0.65}
        />
      ))}
      <circle
        cx={x}
        cy={y}
        r={core - 1}
        fill="var(--color-background)"
        stroke="var(--color-accent)"
      />
    </g>
  );
}

/**
 * Beispielbild für die Seite „Programme“: ein Programmfenster, über dem die MenüTorte aufgeht.
 * „system“ zeigt ein Fenster von Windows, „other“ ein Fremdprogramm mit Dateinamen.
 */
export function ProgramExample({ kind }: { readonly kind: ExampleKind }) {
  const { t } = useTranslation();
  const title = t(`settings.programs.example.${kind}Title`);
  return (
    <figure className="program-example">
      <svg
        viewBox={`0 0 ${String(WINDOW_WIDTH)} ${String(WINDOW_HEIGHT)}`}
        role="img"
        aria-label={t(`settings.programs.example.${kind}Alt`)}
      >
        <rect
          x="1"
          y="1"
          width={WINDOW_WIDTH - 2}
          height={WINDOW_HEIGHT - 2}
          rx="6"
          fill="var(--color-window)"
          stroke="var(--color-text)"
          strokeOpacity="0.4"
        />
        <path
          d="M1 7a6 6 0 0 1 6-6h206a6 6 0 0 1 6 6v14H1z"
          fill="var(--color-text)"
          opacity="0.18"
        />
        {kind === 'system' && !isLinux ? (
          // Windows-Symbol: vier Kacheln.
          <g fill="var(--color-accent)">
            <rect x="9" y="6" width="4" height="4" />
            <rect x="14" y="6" width="4" height="4" />
            <rect x="9" y="11" width="4" height="4" />
            <rect x="14" y="11" width="4" height="4" />
          </g>
        ) : (
          // Fremdprogramm: ein einfaches rundes Symbol.
          <circle cx="14" cy="11" r="5.5" fill="var(--color-warning)" />
        )}
        <text x="26" y="15" fontSize="10" fontWeight="700" fill="var(--color-text)">
          {title}
        </text>
        {[34, 46, 58, 70, 82].map((y, index) => (
          <rect
            key={y}
            x="12"
            y={y}
            width={index % 2 === 0 ? 150 : 110}
            height="5"
            rx="2"
            fill="var(--color-text)"
            opacity="0.22"
          />
        ))}
        <MiniPieGlyph x={150} y={80} />
      </svg>
      <figcaption className="settings__note">{t(`settings.programs.example.${kind}`)}</figcaption>
    </figure>
  );
}
