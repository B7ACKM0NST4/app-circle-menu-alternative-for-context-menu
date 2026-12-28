// Die Mitte der Torte: ihr Name und ihr Symbol.
import type { ReactNode } from 'react';
import { AppLogo } from '../AppLogo.tsx';
import { AppsGridIcon, BackIcon } from './action-icons.tsx';
import { CloseIcon } from './menu-icons.tsx';

export type AppsNav = 'center' | 'circle';

export function coreLabel(
  hasApps: boolean,
  showsApps: boolean,
  nav: AppsNav,
  t: (key: string) => string,
): string {
  if (!hasApps) return t('desktop.menu.close');
  if (!showsApps) return t('desktop.menu.showApps');
  return t(nav === 'circle' ? 'desktop.menu.close' : 'desktop.menu.back');
}

// Die Mitte zeigt das Kachel-Raster für die Favoriten; in den Favoriten „Zurück“ oder ein X zum
// Schließen. Ohne Favoriten steht dort das Programm-Logo.
export function coreIcon(hasApps: boolean, showsApps: boolean, nav: AppsNav): ReactNode {
  const className = 'pie-menu__core-icon';
  const logo = <AppLogo className="pie-menu__core-logo" />;
  if (!hasApps) return logo;
  if (!showsApps) return <AppsGridIcon className={className} />;
  return nav === 'circle' ? (
    <CloseIcon className={className} />
  ) : (
    <BackIcon className={className} />
  );
}
