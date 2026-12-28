import type { CSSProperties } from 'react';
import { arcBaseline, arcFontSize, ArcText, textLook } from './ArcText.tsx';
import {
  OUTER_RING_SIZE,
  THIRD_RING_SIZE,
  ringArc,
  ringSliceStyle,
  SECOND_RING,
  THIRD_RING,
  type ScreenPoint,
  OUTSIDE_BEND,
} from './pie-geometry.ts';
import type { PieMenuItem, PieTone, RingText } from './PieMenu.tsx';
import { clickPoint, moveFocus, SliceContent } from './PieSlices.tsx';

interface PieRingProps {
  readonly tone: PieTone | undefined;
  // Eigene Farbe des Rings; ohne sie gilt die Farbe des Tons.
  readonly color?: string | undefined;
  readonly label: string;
  readonly items: readonly PieMenuItem[];
  // Mitte des Stücks, aus dem der Ring herauswächst.
  readonly aroundDeg: number;
  // Der dritte Ring liegt noch eine Stufe weiter außen.
  readonly outer?: boolean;
  // Ein Ring mit Funktionen wie „Neu“ statt mit Programmen.
  readonly actions?: boolean;
  // Um so viele Pixel rückt der Ring weiter nach außen.
  readonly gap?: number;
  // „arc“: Der Text läuft als Bogen außen am Ring, im Button bleibt nur das Symbol.
  readonly textMode?: RingText;
  // Feste Schriftgröße in Pixeln oder, mit `textFit`, passend zur Breite des Buttons.
  readonly textSize?: number;
  readonly textFit?: boolean;
  readonly textColor?: string | undefined;
  readonly textOutline?: boolean | undefined;
  readonly onChoose: (item: PieMenuItem, at: ScreenPoint) => void;
}

/**
 * Der Außenring um die innere Torte, wie in Variante M: bei „Erzeugen“ grün mit dem, was sich
 * an dieser Stelle anlegen lässt, bei einer App-Kategorie in deren Farbe mit ihren Apps.
 */
export function PieRing({
  tone,
  color,
  label,
  items,
  aroundDeg,
  outer = false,
  actions = false,
  gap = 0,
  textMode = 'inside',
  textSize = 11,
  textFit = false,
  textColor = '',
  textOutline = true,
  onChoose,
}: PieRingProps) {
  const baseShape = outer ? THIRD_RING : SECOND_RING;
  const baseSize = outer ? THIRD_RING_SIZE : OUTER_RING_SIZE;
  const pieSize = baseSize + 2 * gap;
  const innerPx = (baseShape.innerRadius / 100) * baseSize + gap;
  const shape = { ...baseShape, innerRadius: (innerPx / pieSize) * 100 };
  const { startDeg, sliceDeg } = ringArc(items.length, aroundDeg, shape);
  const text = { mode: textMode, size: textSize, fit: textFit };
  const baseline = textMode === 'inside' ? 0 : arcBaseline(textMode, innerPx, pieSize / 2);
  const colors = textLook(textColor, textOutline);
  return (
    <div
      {...colors}
      className={`pie-menu__pie pie-menu__pie--ring pie-menu__pie--${tone ?? 'plain'}${outer ? ' pie-menu__pie--outer' : ''}${actions ? ' pie-menu__pie--actions' : ''}`}
      style={
        {
          '--gap': `${String(gap)}px`,
          ...colors.style,
          ...(color === undefined ? {} : { '--ring': color }),
        } as CSSProperties
      }
    >
      <ul className="pie-menu__ring" role="menu" aria-label={label} onKeyDown={moveFocus}>
        {items.map((item, index) => {
          // Ohne Symbol bliebe der Button leer, darum bleibt der Text dann im Button.
          const onArc = textMode !== 'inside' && Boolean(item.icon) && item.hideLabel !== true;
          const midDeg = startDeg + (index + 0.5) * sliceDeg;
          return (
            <li key={item.id} role="none">
              <button
                type="button"
                role="menuitem"
                className="pie-menu__slice"
                data-colored={color === undefined ? undefined : 'on'}
                style={{
                  ...ringSliceStyle(index, items.length, aroundDeg, shape),
                  // Die Programme einer Kategorie tragen genau deren Farbe.
                  ...(color === undefined ? {} : ({ '--slice-color': color } as CSSProperties)),
                }}
                disabled={item.disabled === true}
                title={item.label}
                aria-label={item.label}
                onClick={(event) => {
                  onChoose(item, clickPoint(event));
                }}
              >
                <SliceContent item={onArc ? { ...item, hideLabel: true } : item} />
              </button>
              {onArc && (
                <ArcText
                  label={item.label}
                  index={index}
                  pieSize={pieSize}
                  midDeg={midDeg}
                  baseline={baseline}
                  bend={textMode === 'arc' ? OUTSIDE_BEND : 1}
                  fontSize={arcFontSize(item.label, text, baseline, sliceDeg)}
                />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
