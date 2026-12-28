import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { AppsGridIcon, BackIcon } from './action-icons.tsx';
import { CloseIcon } from './menu-icons.tsx';
import {
  ARC_TEXT_GAP,
  ARC_TEXT_MARGIN,
  arcReach,
  circleReach,
  fitPieCenter,
  MAIN_PIE_SIZE,
  OUTER_RING_SIZE,
  ringArc,
  sliceMidDeg,
  THIRD_RING,
  THIRD_RING_SIZE,
  widestReach,
  type Reach,
  type RingShape,
  type ScreenPoint,
} from './pie-geometry.ts';
import { PieRing } from './PieRing.tsx';
import { PieSlices } from './PieSlices.tsx';
import { coreIcon, coreLabel } from './pie-core.tsx';
import type {
  PieAnimation,
  PieDisplay,
  PieExit,
  PieLayout,
  PieMenuItem,
  RingLook,
  RingText,
} from './pie-types.ts';
import './PieMenu.css';

export type * from './pie-types.ts';

interface PieMenuProps {
  readonly at: ScreenPoint;
  readonly items: readonly PieMenuItem[];
  // App-Kategorien mit ihren Apps; ohne sie schließt die Mitte das Menü.
  readonly apps?: readonly PieMenuItem[] | undefined;
  // Der äußere Standardkreis der Apps, solange keine Kategorie offen ist (z. B. Favoriten ohne Kategorie).
  readonly appsRoot?: readonly PieMenuItem[] | undefined;
  // Inhalt eines dritten Rings; er erscheint in den Apps, sobald ein Außenring offen ist.
  readonly outerItems?: readonly PieMenuItem[] | undefined;
  // Wo „Zurück“ und „Schließen“ in den Apps stehen: Mitte = zurück oder beide im Kreis.
  readonly appsNav?: 'center' | 'circle' | undefined;
  readonly label: string;
  // Womit das Menü beginnt; „apps“ z. B. bei Rechtsklick in einem Tool der Tab-Bar.
  readonly startMode?: PieMode | undefined;
  // Wie die Stücke beim Öffnen erscheinen; die Bewegung steckt in PieMenu.css.
  readonly animation?: PieAnimation | undefined;
  // Was ein Stück zeigt: Symbol und Text, nur das Symbol oder nur den Text.
  readonly display?: PieDisplay | undefined;
  // Wo Symbol und Text im Stück sitzen: mittig oder mit mehr Abstand zum äußeren Rand.
  readonly layout?: PieLayout | undefined;
  // Faktor für die ganze Torte und getrennt dafür die Beschriftung; 1 ist die Standardgröße.
  readonly scale?: number | undefined;
  readonly labelScale?: number | undefined;
  // Faktor für die Symbole der Button (z. B. Programmsymbole); 1 ist die Standardgröße.
  readonly iconScale?: number | undefined;
  // Abweichender Faktor für die Symbole der Programme, falls das Plugin eine eigene Größe hat.
  readonly appsIconScale?: number | undefined;
  // Deckkraft der Stückflächen von 0 bis 1.
  readonly opacity?: number | undefined;
  // Deckkraft von Symbolen und Text von 0 bis 1, unabhängig von den Flächen.
  readonly contentOpacity?: number | undefined;
  // Lücken zwischen den Stücken, damit sie klar getrennt aussehen.
  readonly dividers?: boolean | undefined;
  // Breite der Trennstriche in Pixeln und ihre Farbe (CSS-Wert); ohne Farbe bleibt die Lücke durchsichtig.
  readonly dividerWidth?: number | undefined;
  readonly dividerColor?: string | undefined;
  // Bewegung auch dann zeigen, wenn Windows „Animationen anzeigen“ ausgeschaltet hat.
  readonly animateAlways?: boolean | undefined;
  // Tempo der Animation in Prozent; 100 ist der Standard, mehr ist schneller.
  readonly animationSpeed?: number | undefined;
  readonly exitAnimation?: PieExit | undefined;
  // Lage der Texte in allen Kreisen: im Feld oder als Bogen.
  readonly ringText?: RingText | undefined;
  // Eigenes Aussehen für den zweiten Ring der Programme, falls das Plugin eines hat.
  readonly appsLook?: RingLook | undefined;
  // Schriftgröße des Bogentexts; mit `ringTextFit` richtet sie sich nach der Breite des Buttons.
  readonly ringTextSize?: number | undefined;
  readonly ringTextFit?: boolean | undefined;
  // Eigene Schriftfarbe (#rrggbb) und der Rand um den Bogentext.
  readonly textColor?: string | undefined;
  readonly textOutline?: boolean | undefined;
  readonly onClose: () => void;
}

// So lange läuft der Abgang (vor dem Tempo-Faktor); danach erst schließt die Torte und die Aktion läuft.
const EXIT_MS = 180;

type PieMode = 'actions' | 'apps';

// Kennungen der Stücke, die das Menü selbst anbietet.
const ROOT_ID = '__root';
const BACK_ID = '__back';
const CLOSE_ID = '__close';

function viewSize(): ScreenPoint {
  return { x: window.innerWidth, y: window.innerHeight };
}

/**
 * Kontextmenü als Torte (Wunsch 2026-12-14), nach Variante M „Torten-Menü“ aus Adminmenü →
 * Vorschläge → Startmenü. Die innere Torte zeigt die Funktionen; ein Stück mit Unterpunkten
 * („Erzeugen“) klappt den Außenring auf. Die Mitte schaltet zwischen Funktionen und Apps um, die
 * Apps stehen wie im Vorschlag nach Kategorien im Außenring. Klick außerhalb oder Escape
 * schließen; Escape geht zuerst einen Schritt zurück.
 */
export function PieMenu({
  at,
  items,
  apps,
  appsRoot,
  outerItems,
  appsNav = 'center',
  label,
  startMode = 'actions',
  animation = 'sweep',
  display = 'both',
  layout = 'center',
  scale = 1,
  labelScale = 1,
  iconScale = 1,
  appsIconScale,
  opacity = 1,
  contentOpacity = 1,
  dividers = false,
  dividerWidth,
  dividerColor,
  animateAlways = false,
  animationSpeed = 100,
  exitAnimation = 'none',
  ringText = 'inside',
  appsLook,
  ringTextSize = 11,
  ringTextFit = false,
  textColor = '',
  textOutline = true,
  onClose,
}: PieMenuProps) {
  const { t } = useTranslation();
  // Gesetzt, sobald ein Button gewählt ist und der Abgang läuft.
  const [leaving, setLeaving] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  // Wird die Torte mit der Tastatur bedient? Nur dann leuchtet der Button mit dem Fokus auf.
  const [keyboard, setKeyboard] = useState(false);
  const hasThirdRing = apps !== undefined && (outerItems?.length ?? 0) > 0;
  // Ohne Apps gibt es nichts zu zeigen, dann beginnt das Menü immer mit den Funktionen.
  const beginsWithApps = startMode === 'apps' && apps !== undefined;
  const [mode, setMode] = useState<PieMode>(beginsWithApps ? 'apps' : 'actions');
  const [openId, setOpenId] = useState<string | null>(null);
  // Was die Mitte schon kann, kommt nicht noch einmal in den Kreis: Ist die Mitte „Zurück“, steht
  // „Schließen“ im Kreis, und umgekehrt.
  const navItems: PieMenuItem[] =
    appsNav === 'circle'
      ? [{ id: BACK_ID, label: t('desktop.menu.back'), icon: <BackIcon /> }]
      : [{ id: CLOSE_ID, label: t('desktop.menu.close'), icon: <CloseIcon /> }];
  // Der Standardkreis (Programme ohne Kategorie) ist ein eigener Button vor den Kategorien, damit er
  // erreichbar bleibt, obwohl er nicht mehr von selbst aufgeht.
  const rootButton: PieMenuItem[] =
    appsRoot === undefined
      ? []
      : [
          {
            id: ROOT_ID,
            label: t('desktop.menu.standard'),
            icon: <AppsGridIcon />,
            children: appsRoot,
          },
        ];
  const shown =
    mode === 'apps' && apps !== undefined ? [...rootButton, ...apps, ...navItems] : items;
  const openIndex = shown.findIndex((item) => item.id === openId);
  const openItem = openIndex === -1 ? undefined : shown[openIndex];

  const thirdRing = mode === 'apps' && hasThirdRing && openItem?.children !== undefined;
  // Bei „Nur Symbole“ erscheint auch kein Bogentext.
  const textMode = display === 'icons' ? 'inside' : ringText;
  const ownLook = mode === 'apps' ? appsLook : undefined;
  const look = ownLook ?? { ringText, ringTextSize, ringTextFit, textColor, textOutline };
  const ringMode = display === 'icons' ? 'inside' : look.ringText;
  // Abrücken muss der Ring nur, wenn der innere Kreis seinen Text außen trägt.
  const ringGap = textMode === 'arc' ? ARC_TEXT_GAP : 0;
  const openDeg = openItem?.id === ROOT_ID ? 0 : sliceMidDeg(openIndex, shown.length);

  // Am Rand zählt nur, was gerade zu sehen ist. Sonst hielte der Kreis auch dann Abstand, wenn gar kein
  // Außenring offen ist, und läge neben der Maus.
  const ringReach = (count: number, size: number, textRoom: number, shape?: RingShape): Reach => {
    const { startDeg, sliceDeg } = ringArc(count, openDeg, shape);
    const radius = (size + 2 * ringGap + textRoom) / 2;
    return arcReach(startDeg, startDeg + sliceDeg * count, radius * scale);
  };
  const reaches = [
    circleReach(((MAIN_PIE_SIZE + (textMode === 'arc' ? ARC_TEXT_MARGIN : 0)) / 2) * scale),
  ];
  if (openItem?.children !== undefined) {
    const textRoom = ringMode === 'arc' ? ARC_TEXT_MARGIN : 0;
    reaches.push(ringReach(openItem.children.length, OUTER_RING_SIZE, textRoom));
  }
  if (thirdRing) reaches.push(ringReach(outerItems?.length ?? 0, THIRD_RING_SIZE, 0, THIRD_RING));
  const center = fitPieCenter(at, widestReach(reaches), viewSize());

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
    };
  }, [onClose]);

  // Der Fokus springt in den Ring, der gerade aufgegangen ist.
  useEffect(() => {
    const ring =
      openId === null ? '.pie-menu__pie--main' : '.pie-menu__pie--ring:not(.pie-menu__pie--outer)';
    rootRef.current
      ?.querySelector<HTMLButtonElement>(`${ring} .pie-menu__slice:not(:disabled)`)
      ?.focus();
  }, [openId, mode]);

  function switchMode() {
    if (apps === undefined) {
      onClose();
      return;
    }
    const next = mode === 'actions' ? 'apps' : 'actions';
    setMode(next);
    // Beim Wechsel geht kein Kreis von selbst auf: man will selbst wählen.
    setOpenId(null);
  }

  function choose(item: PieMenuItem, point: ScreenPoint) {
    if (item.id === BACK_ID) {
      switchMode();
      return;
    }
    if (item.id === CLOSE_ID) {
      onClose();
      return;
    }
    if (item.children !== undefined) {
      // Ein zweiter Klick schließt die Kategorie; in den Apps zeigt der Ring dann wieder den Standardkreis.
      setOpenId(openId === item.id ? null : item.id);
      return;
    }
    // Hat Windows Animationen aus (und sind sie nicht erzwungen), gibt es keinen Abgang.
    const calm = !animateAlways && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (exitAnimation === 'none' || calm || leaving) {
      onClose();
      item.onSelect?.(point);
      return;
    }
    setLeaving(true);
    window.setTimeout(
      () => {
        onClose();
        item.onSelect?.(point);
      },
      (EXIT_MS * 100) / animationSpeed,
    );
  }

  function stepBack() {
    if (mode === 'apps' && appsRoot !== undefined && openId !== null && openId !== ROOT_ID) {
      setOpenId(ROOT_ID);
    } else if (mode === 'apps' && !beginsWithApps) switchMode();
    else if (mode === 'apps') onClose();
    else if (openId !== null) setOpenId(null);
    else onClose();
  }

  const showsApps = mode === 'apps';
  return createPortal(
    <div
      ref={rootRef}
      className="pie-menu"
      data-animation={animation}
      data-motion={animateAlways ? 'always' : 'system'}
      data-leaving={leaving ? exitAnimation : undefined}
      data-display={display}
      data-layout={layout}
      data-dividers={dividers ? 'on' : undefined}
      data-keyboard={keyboard ? '' : undefined}
      onPointerMove={() => {
        if (keyboard) setKeyboard(false);
      }}
      style={
        {
          left: center.x,
          top: center.y,
          '--pie-scale': scale,
          '--label-scale': labelScale,
          '--icon-scale': mode === 'apps' ? (appsIconScale ?? iconScale) : iconScale,
          '--pie-opacity': `${String(Math.round(opacity * 100))}%`,
          '--pie-content-opacity': `${String(Math.round(contentOpacity * 100))}%`,
          '--anim-factor': 100 / animationSpeed,
        } as CSSProperties
      }
      onContextMenu={(event) => {
        event.preventDefault();
      }}
      onKeyDown={(event) => {
        setKeyboard(true);
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        stepBack();
      }}
    >
      {thirdRing && (
        <PieRing
          key={`outer-${openItem.id}`}
          outer
          tone={undefined}
          label={t('desktop.menu.examples')}
          items={outerItems ?? []}
          gap={ringGap}
          textMode={ringMode}
          textSize={look.ringTextSize}
          textFit={look.ringTextFit}
          textColor={look.textColor}
          textOutline={look.textOutline}
          aroundDeg={openDeg}
          onChoose={choose}
        />
      )}
      {openItem?.children !== undefined && (
        <PieRing
          // Ein neuer Schlüssel lässt den Ring bei jedem Wechsel neu einschwingen.
          key={openItem.id}
          tone={openItem.tone}
          color={openItem.color}
          label={openItem.label}
          items={openItem.children}
          // Unter einem dritten Ring hat der Text außen keinen Platz, er rückt in die Felder.
          textMode={thirdRing && ringMode === 'arc' ? 'inside' : ringMode}
          actions={mode === 'actions'}
          gap={ringGap}
          textSize={look.ringTextSize}
          textFit={look.ringTextFit}
          textColor={look.textColor}
          textOutline={look.textOutline}
          aroundDeg={openDeg}
          onChoose={choose}
        />
      )}
      <PieSlices
        key={mode}
        dividerWidth={dividers ? dividerWidth : undefined}
        dividerColor={dividers ? dividerColor : undefined}
        className="pie-menu__pie pie-menu__pie--main"
        label={showsApps ? t('desktop.menu.apps') : label}
        items={shown}
        openId={openId}
        text={{ mode: textMode, size: ringTextSize, fit: ringTextFit }}
        textColor={textColor}
        textOutline={textOutline}
        onChoose={(item, _index, point) => {
          choose(item, point);
        }}
        core={{
          label: coreLabel(apps !== undefined, showsApps, appsNav, t),
          icon: coreIcon(apps !== undefined, showsApps, appsNav),
          onClick: showsApps && appsNav === 'circle' ? onClose : switchMode,
        }}
      />
    </div>,
    document.body,
  );
}
