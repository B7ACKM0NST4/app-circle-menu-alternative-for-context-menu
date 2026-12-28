import { type CSSProperties, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppWindowIcon, BackIcon } from '../pie-menu/action-icons.tsx';
import { CloseIcon } from '../pie-menu/menu-icons.tsx';
import type { PieMenuItem } from '../pie-menu/PieMenu.tsx';
import { PieSlices } from '../pie-menu/PieSlices.tsx';
import '../pie-menu/PieMenu.css';
import { Segmented } from './Segmented.tsx';
import { BASE_PIE_SIZE } from './size-math.ts';
import type { Settings } from './settings-api.ts';

const CHOICES = ['center', 'circle'] as const;
type Nav = (typeof CHOICES)[number];

const SCALE = 0.75;
const HOVER_INTERVAL_MS = 1200;
// Dieselben Kennungen wie in PieMenu.tsx, damit CSS und Beispielbild die Stücke wiederfinden.
const BACK_ID = '__back';
const CLOSE_ID = '__close';

interface Props {
  readonly settings: Settings;
  readonly change: (next: Settings) => void;
}

/** Die Wahl für „Zurück“ und „Schließen“, darunter ein Beispielbild mit farbigen Markierungen. */
export function FavoritesNavChoice({ settings, change }: Props) {
  const { t } = useTranslation();
  const hot = useAlternating();
  const nav: Nav = settings.favoritesNav === 'circle' ? 'circle' : 'center';

  return (
    <>
      <Segmented
        label={t('settings.favorites.nav.legend')}
        options={CHOICES.map((value) => ({ value, title: t(`settings.favorites.nav.${value}`) }))}
        selected={nav}
        onSelect={(favoritesNav) => {
          change({ ...settings, favoritesNav });
        }}
      />
      <div className="nav-choice" data-hot={hot}>
        <ul className="nav-choice__legend">
          <li className="nav-choice__core">{t(`settings.favorites.nav.${nav}Core`)}</li>
          <li className="nav-choice__ring">{t(`settings.favorites.nav.${nav}Ring`)}</li>
        </ul>
        <NavPreview nav={nav} />
      </div>
    </>
  );
}

/**
 * Wechselt im Takt zwischen Mitte und Button im Kreis, damit man sieht, dass beide zusammengehören.
 * Wer in Windows „weniger Bewegung“ wählt, bekommt stattdessen beide dauerhaft hervorgehoben.
 */
function useAlternating(): 'core' | 'ring' | 'both' {
  const [hot, setHot] = useState<'core' | 'ring'>('core');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (calm) return;
    const timer = window.setInterval(() => {
      setHot((current) => (current === 'core' ? 'ring' : 'core'));
    }, HOVER_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [calm]);

  return calm ? 'both' : hot;
}

/** Eine kleine echte Torte der Favoriten; die Mitte und der Button im Kreis tragen die Markierung. */
function NavPreview({ nav }: { readonly nav: Nav }) {
  const { t } = useTranslation();
  const samples = ['sampleOne', 'sampleTwo', 'sampleThree'] as const;
  const items: PieMenuItem[] = [
    ...samples.map((key) => ({
      id: key,
      label: t(`settings.favorites.nav.${key}`),
      icon: <AppWindowIcon />,
    })),
    nav === 'center'
      ? { id: CLOSE_ID, label: t('desktop.menu.close'), icon: <CloseIcon /> }
      : { id: BACK_ID, label: t('desktop.menu.back'), icon: <BackIcon /> },
  ];
  const frame = BASE_PIE_SIZE * SCALE;
  const style = { '--pie-scale': SCALE, '--label-scale': 1, '--anim-factor': 1 } as CSSProperties;
  const className = 'pie-menu__core-icon';

  return (
    <div
      className="mini-pie nav-preview"
      style={{ width: frame, height: frame }}
      aria-hidden="true"
    >
      <div
        className="pie-menu pie-menu--preview"
        data-animation="none"
        data-display="both"
        data-layout="center"
        style={style}
      >
        <PieSlices
          className="pie-menu__pie pie-menu__pie--main"
          label=""
          items={items}
          openId={null}
          onChoose={() => undefined}
          core={{
            label: '',
            icon:
              nav === 'center' ? (
                <BackIcon className={className} />
              ) : (
                <CloseIcon className={className} />
              ),
            onClick: () => undefined,
          }}
        />
      </div>
    </div>
  );
}
