import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { arcBaseline, arcFontSize, ArcText, textLook, type ArcSetting } from './ArcText.tsx';
import {
  dividerGapDeg,
  MAIN_PIE_CORE,
  fitFontSize,
  fitLabel,
  MAIN_PIE_SIZE,
  sliceMidDeg,
  sliceStyle,
  type ScreenPoint,
  OUTSIDE_BEND,
} from './pie-geometry.ts';
import type { PieMenuItem } from './PieMenu.tsx';

export interface PieCore {
  readonly label: string;
  readonly icon: ReactNode;
  readonly onClick: () => void;
}

interface PieSlicesProps {
  readonly className: string;
  readonly label: string;
  readonly items: readonly PieMenuItem[];
  // Das Stück, dessen Außenring gerade offen ist.
  readonly openId: string | null;
  readonly onChoose: (item: PieMenuItem, index: number, at: ScreenPoint) => void;
  readonly core: PieCore;
  // Ohne Angabe stehen die Texte in den Feldern.
  readonly text?: ArcSetting | undefined;
  // Eigene Schriftfarbe (leer: Theme) und der Rand um den Bogentext.
  readonly textColor?: string | undefined;
  readonly textOutline?: boolean | undefined;
  // Breite der Trennstriche in Pixeln; ohne Wert gilt die schmale Standardlücke.
  readonly dividerWidth?: number | undefined;
  // Farbe der Trennstriche (#rrggbb); ohne Farbe bleibt die Lücke durchsichtig.
  readonly dividerColor?: string | undefined;
}

// Linien von der Mitte zu den Stückgrenzen, hinter den Stücken: sie füllen die Lücken mit Farbe.
// Jede Linie ist ein eigenes, kreisgroßes Bild, damit sie genau so auftritt wie ihr Stück.
function DividerLines({ count, width, color }: { count: number; width: number; color: string }) {
  if (count < 2) return null;
  return Array.from({ length: count }, (_, index) => {
    const angle = ((360 / count) * index * Math.PI) / 180;
    return (
      <svg
        key={index}
        className="pie-menu__divider"
        viewBox="0 0 100 100"
        style={{ '--i': index } as CSSProperties}
        aria-hidden="true"
      >
        <line
          x1="50"
          y1="50"
          x2={50 + Math.sin(angle) * 50}
          y2={50 - Math.cos(angle) * 50}
          style={{ stroke: color }}
          strokeWidth={(width / MAIN_PIE_SIZE) * 100}
        />
      </svg>
    );
  });
}
// Pfeiltasten wandern reihum über die wählbaren Stücke, wie in einem Menü.
export function moveFocus(event: KeyboardEvent<HTMLUListElement>) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (step === undefined) return;
  event.preventDefault();
  const slices = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>('.pie-menu__slice:not(:disabled)'),
  ];
  const current = slices.indexOf(document.activeElement as HTMLButtonElement);
  slices.at((current + step) % slices.length)?.focus();
}

// Tastatur liefert keine Mausposition, dann gilt die Mitte des Stücks.
export function clickPoint(event: MouseEvent<HTMLButtonElement>): ScreenPoint {
  if (event.detail !== 0) return { x: event.clientX, y: event.clientY };
  const box = event.currentTarget.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

export function SliceContent({ item }: { readonly item: PieMenuItem }) {
  return (
    <span className={`pie-menu__content${item.icon ? '' : ' pie-menu__content--no-icon'}`}>
      {item.icon}
      {(item.hideLabel !== true || !item.icon) && (
        <span className="pie-menu__label">{item.label}</span>
      )}
    </span>
  );
}

/** Rückt lange Texte so, dass sie in ihrem Feld bleiben. */
function labelStyle(item: PieMenuItem, index: number, count: number) {
  if (item.hideLabel === true || !item.icon) return undefined;
  const { shift, scale } = fitLabel(item.label, index, count);
  return { '--label-shift': `${String(shift)}px`, '--label-fit': scale } as CSSProperties;
}

/** Die innere Torte: Stücke im Kreis, in der Mitte ein runder Knopf (Apps/Funktionen). */
export function PieSlices({
  className,
  label,
  items,
  openId,
  onChoose,
  core,
  text = { mode: 'inside', size: 11, fit: false },
  dividerWidth,
  dividerColor,
  textColor = '',
  textOutline = true,
}: PieSlicesProps) {
  const gapDeg = dividerWidth === undefined ? undefined : dividerGapDeg(dividerWidth);
  const { mode } = text;
  const baseline = mode === 'inside' ? 0 : arcBaseline(mode, MAIN_PIE_CORE, MAIN_PIE_SIZE / 2);
  const sliceDeg = 360 / items.length;
  return (
    <div
      className={`${className} pie-menu__pie--text-${mode}`}
      {...textLook(textColor, textOutline)}
    >
      {dividerWidth !== undefined && dividerColor !== undefined && (
        <DividerLines count={items.length} width={dividerWidth} color={dividerColor} />
      )}
      <ul className="pie-menu__ring" role="menu" aria-label={label} onKeyDown={moveFocus}>
        {items.map((item, index) => {
          // Ohne Symbol bliebe das Feld leer, darum bleibt der Text dann darin.
          const onArc = mode !== 'inside' && Boolean(item.icon) && item.hideLabel !== true;
          return (
            <li
              key={item.id}
              role="none"
              style={onArc ? undefined : labelStyle(item, index, items.length)}
            >
              <button
                type="button"
                role="menuitem"
                data-id={item.id}
                className={`pie-menu__slice pie-menu__slice--${item.tone ?? 'plain'}`}
                data-colored={item.color === undefined ? undefined : 'on'}
                style={{
                  ...sliceStyle(index, items.length, gapDeg),
                  ...(item.color === undefined ? {} : { '--slice-color': item.color }),
                }}
                aria-label={item.label}
                disabled={item.disabled === true}
                aria-haspopup={item.children === undefined ? undefined : 'menu'}
                aria-expanded={item.children === undefined ? undefined : openId === item.id}
                onClick={(event) => {
                  onChoose(item, index, clickPoint(event));
                }}
              >
                <SliceContent item={onArc ? { ...item, hideLabel: true } : item} />
              </button>
              {onArc && (
                <ArcText
                  label={item.label}
                  index={index}
                  pieSize={MAIN_PIE_SIZE}
                  midDeg={sliceMidDeg(index, items.length)}
                  baseline={baseline}
                  bend={mode === 'arc' ? OUTSIDE_BEND : 1}
                  // Innen ist wenig Platz: Lange Namen werden kleiner, statt ins Nachbarfeld zu laufen.
                  fontSize={Math.min(
                    arcFontSize(item.label, text, baseline, sliceDeg),
                    fitFontSize(item.label, baseline, sliceDeg),
                  )}
                />
              )}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="pie-menu__core"
        aria-label={core.label}
        title={core.label}
        onClick={core.onClick}
      >
        {core.icon}
      </button>
    </div>
  );
}
