import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppLogo } from '../AppLogo.tsx';
import brandLogo from '../assets/brand-logo.png';
import { ABOUT_AUTHOR } from './about-info.ts';
import { Icon, type IconName } from './Icon.tsx';
import { PluginIcon } from './PluginIcon.tsx';

export interface NavEntry {
  readonly id: string;
  readonly title: string;
  readonly icon: IconName;
  // Plugins tragen zum Symbol das Puzzle-Abzeichen.
  readonly plugin?: boolean;
  // Plugins, die unter diesem Bereich liegen.
  readonly children?: readonly NavEntry[];
}

interface SidebarProps {
  readonly status: string;
  readonly query: string;
  readonly onSearch: (query: string) => void;
  readonly entries: readonly NavEntry[];
  readonly current: string;
  readonly onOpen: (id: string) => void;
  // Steht zwischen Logo und Suche.
  readonly themeSwitch: ReactNode;
}

/** Seitenleiste wie in den Windows-11-Einstellungen: Logo, Suche und Bereiche. */
export function Sidebar({
  status,
  query,
  onSearch,
  entries,
  current,
  onOpen,
  themeSwitch,
}: SidebarProps) {
  const { t } = useTranslation();

  return (
    <aside className="sidebar">
      <header className="sidebar__account">
        <AppLogo />
        <span>
          <strong>{t('appName')}</strong>
          <span className="sidebar__status">{status}</span>
        </span>
      </header>
      {themeSwitch}
      <label className="sidebar__search">
        <input
          type="search"
          value={query}
          placeholder={t('settings.search.placeholder')}
          aria-label={t('settings.search.placeholder')}
          onChange={(event) => {
            onSearch(event.target.value);
          }}
        />
        <Icon name="search" />
      </label>
      <nav className="sidebar__nav" aria-label={t('settings.areas')}>
        <ul>
          {entries.map((entry) => (
            <NavRowItem key={entry.id} entry={entry} current={current} onOpen={onOpen} />
          ))}
        </ul>
      </nav>
      <button
        type="button"
        className="sidebar__brand"
        onClick={() => {
          onOpen('about');
        }}
      >
        <img src={brandLogo} alt="" width="28" height="28" />
        <span>
          {t('brand.by')} <strong>{ABOUT_AUTHOR}</strong>
        </span>
      </button>
    </aside>
  );
}

interface NavRowItemProps {
  readonly entry: NavEntry;
  readonly current: string;
  readonly onOpen: (id: string) => void;
}

function NavRowItem({ entry, current, onOpen }: NavRowItemProps) {
  const { id, title, icon, plugin, children } = entry;

  return (
    <li>
      <button
        type="button"
        aria-current={id === current ? 'page' : undefined}
        onClick={() => {
          onOpen(id);
        }}
      >
        {plugin === true ? <PluginIcon icon={icon} /> : <Icon name={icon} />}
        <span>{title}</span>
      </button>
      {children !== undefined && children.length > 0 && (
        <ul className="sidebar__sub">
          {children.map((child) => (
            <NavRowItem key={child.id} entry={child} current={current} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </li>
  );
}
