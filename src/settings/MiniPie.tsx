import type { CSSProperties } from 'react';
import { AppLogo } from '../AppLogo.tsx';
import { useTranslation } from 'react-i18next';
import { ACTION_ICONS } from '../pie-menu/action-icons.tsx';
import type { PieAnimation, PieDisplay, PieLayout, PieMenuItem } from '../pie-menu/PieMenu.tsx';
import { PieSlices } from '../pie-menu/PieSlices.tsx';
import '../pie-menu/PieMenu.css';
import { BASE_PIE_SIZE } from './size-math.ts';

// Vier Stücke genügen für ein Beispielbild; „newFolder“ ist dabei, weil es den Text umbricht.
const EXAMPLE_ACTIONS = ['copy', 'paste', 'newFolder', 'delete'] as const;
const SCALE = 0.75;

interface MiniPieProps {
  readonly display: PieDisplay;
  readonly layout: PieLayout;
  readonly animation: PieAnimation;
  // Tempo der Animation in Prozent; fehlt es, läuft sie im Standardtempo.
  readonly speed?: number;
  // Lücken zwischen den Stücken zeigen.
  readonly dividers?: boolean;
  // Breite und Farbe der Trennstriche, wie in der großen Torte.
  readonly dividerWidth?: number;
  readonly dividerColor?: string | undefined;
  // Faktor für die Symbole; 1 ist die Standardgröße.
  readonly iconScale?: number;
  // Eigene Beispielfelder statt der Funktionen.
  readonly items?: readonly PieMenuItem[];
}

/**
 * Kleine echte Torte als Beispielbild neben einer Einstellung. Sie nutzt dieselben Bausteine und
 * dasselbe CSS wie die große Torte, darum zeigt sie die Wirkung der Wahl genau so, wie sie ist.
 */
export function MiniPie({
  display,
  layout,
  animation,
  speed = 100,
  dividers = false,
  dividerWidth,
  dividerColor,
  iconScale = 1,
  items,
}: MiniPieProps) {
  const { t } = useTranslation();
  const actions: PieMenuItem[] = EXAMPLE_ACTIONS.map((id) => ({
    id,
    label: t(`desktop.menu.${id}`),
    icon: ACTION_ICONS[id]?.() ?? null,
  }));
  const frame = BASE_PIE_SIZE * SCALE;
  const style = {
    '--pie-scale': SCALE,
    '--label-scale': 1,
    '--icon-scale': iconScale,
    '--anim-factor': 100 / speed,
  } as CSSProperties;

  return (
    <div className="mini-pie" style={{ width: frame, height: frame }} aria-hidden="true">
      <div
        className="pie-menu pie-menu--preview"
        data-animation={animation}
        data-display={display}
        data-layout={layout}
        data-dividers={dividers ? 'on' : undefined}
        style={style}
      >
        <PieSlices
          className="pie-menu__pie pie-menu__pie--main"
          label=""
          items={items ?? actions}
          dividerWidth={dividers ? dividerWidth : undefined}
          dividerColor={dividers ? dividerColor : undefined}
          openId={null}
          onChoose={() => undefined}
          core={{
            label: '',
            icon: <AppLogo className="pie-menu__core-logo" />,
            onClick: () => undefined,
          }}
        />
      </div>
    </div>
  );
}
