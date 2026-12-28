import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { AppLogo } from '../AppLogo.tsx';
import { AppWindowIcon, CategoryFolderIcon } from '../pie-menu/action-icons.tsx';
import {
  ARC_TEXT_GAP,
  ARC_TEXT_MARGIN,
  MAIN_PIE_SIZE,
  OUTER_RING_SIZE,
  sliceMidDeg,
} from '../pie-menu/pie-geometry.ts';
import type { PieMenuItem, RingLook } from '../pie-menu/PieMenu.tsx';
import { PieRing } from '../pie-menu/PieRing.tsx';
import { PieSlices } from '../pie-menu/PieSlices.tsx';
import '../pie-menu/PieMenu.css';
import type { Settings } from './settings-api.ts';

const SCALE = 0.75;
// Platz für den abgerückten Ring und den Bogentext, damit das Bild beim Umstellen nicht springt.
const REACH = OUTER_RING_SIZE / 2 + ARC_TEXT_GAP + ARC_TEXT_MARGIN / 2;

interface Props {
  // Der erste Ring sieht aus wie unter „Aussehen“ eingestellt.
  readonly settings: Settings;
  // Die Werte, die nur für den zweiten Ring gelten.
  readonly look: RingLook;
  // Größe der Programmsymbole in Prozent.
  readonly iconSize: number;
}

/** Bild mit beiden Ringen: innen die Kategorien, außen die Programme der ersten. */
export function TwoRingPreview({ settings, look, iconSize }: Props) {
  const { t } = useTranslation();
  const iconsOnly = settings.sliceDisplay === 'icons';
  const textMode = iconsOnly ? 'inside' : settings.ringText;
  const categories: PieMenuItem[] = [
    t('desktop.menu.standard'),
    'Internet',
    t('settings.favorites.nav.sampleTwo'),
    t('settings.favorites.nav.sampleThree'),
  ].map((label, index) => ({
    id: `category-${String(index)}`,
    label,
    icon: <CategoryFolderIcon />,
    children: [],
  }));
  const programs: PieMenuItem[] = ['Firefox', 'Terminal', 'Bitwig Studio'].map((label) => ({
    id: label,
    label,
    icon: <AppWindowIcon />,
  }));
  const style = {
    top: REACH * SCALE,
    '--pie-scale': SCALE,
    '--label-scale': 1,
    '--icon-scale': iconSize / 100,
  } as CSSProperties;

  return (
    <div
      className="two-ring-preview pie-colors"
      style={{ width: 2 * REACH * SCALE, height: (REACH + MAIN_PIE_SIZE / 2) * SCALE }}
      aria-hidden="true"
    >
      <div
        className="pie-menu pie-menu--preview"
        data-animation="none"
        data-display={settings.sliceDisplay}
        data-layout={settings.sliceLayout}
        style={style}
      >
        <PieRing
          tone={undefined}
          label=""
          items={programs}
          aroundDeg={sliceMidDeg(0, categories.length)}
          gap={textMode === 'arc' ? ARC_TEXT_GAP : 0}
          textMode={iconsOnly ? 'inside' : look.ringText}
          textSize={look.ringTextSize}
          textFit={look.ringTextFit}
          textColor={look.textColor}
          textOutline={look.textOutline}
          onChoose={() => undefined}
        />
        <PieSlices
          className="pie-menu__pie pie-menu__pie--main"
          label=""
          items={categories}
          openId="category-0"
          text={{ mode: textMode, size: settings.ringTextSize, fit: settings.ringTextFit }}
          textColor={settings.textColor}
          textOutline={settings.textOutline}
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
