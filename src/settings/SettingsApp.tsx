import { listen } from '@tauri-apps/api/event';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AboutPage } from './pages/AboutPage.tsx';
import { GeneralPage } from './pages/GeneralPage.tsx';
import { MenuPage } from './pages/MenuPage.tsx';
import { PluginsPage } from './pages/PluginsPage.tsx';
import { ProfilesPage } from './pages/ProfilesPage.tsx';
import { ProgramsPage } from './pages/ProgramsPage.tsx';
import { ThemePage } from './pages/ThemePage.tsx';
import { PluginFrame } from '../plugins/PluginFrame.tsx';
import { Icon, isIconName, type IconName } from './Icon.tsx';
import { PluginIcon } from './PluginIcon.tsx';
import { pluginName } from './plugin-name.ts';
import { PreviewCard } from './PreviewCard.tsx';
import { PAGES, search, type Hit, type ProgramPage } from './search-index.ts';
import { MultipleSections, TargetSection } from './Section.tsx';
import { loadSettings, storeSettings, type Settings } from './settings-api.ts';
import { ShortcutPrompt } from './ShortcutPrompt.tsx';
import { Sidebar, type NavEntry } from './Sidebar.tsx';
import { useLanguage } from '../use-language.ts';
import { ThemeSky } from './ThemeSky.tsx';
import { UiThemeSwitch } from './UiThemeSwitch.tsx';
import { useUiTheme } from './use-ui-theme.ts';
import { useActiveProfile } from './use-active-profile.ts';
import { applyTheme } from './use-live-settings.ts';
import { useTriggerAvailable } from './use-mouse-triggers.ts';
import { usePlugins } from './use-plugins.ts';
import './SettingsApp.css';
import './SettingsWindow.css';

const ICONS: Record<ProgramPage, IconName> = {
  general: 'mouse',
  programs: 'apps',
  menu: 'pie',
  theme: 'palette',
  profiles: 'person',
  plugins: 'plugin',
  about: 'info',
};

const isProgramPage = (id: string): id is ProgramPage => (PAGES as readonly string[]).includes(id);

/** Einstellungsfenster mit Seitenleiste; jede Änderung wird sofort gespeichert und gilt sofort. */
export function SettingsApp() {
  const { t, i18n } = useTranslation();
  const [settings, setSettings] = useState<Settings | null>(null);
  // Ein Bereich des Programms oder die Kennung eines Plugins.
  const [page, setPage] = useState('general');
  const [target, setTarget] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const plugins = usePlugins();
  const profile = useActiveProfile(settings);
  const triggerAvailable = useTriggerAvailable();
  const { theme, sky } = useUiTheme(settings?.uiTheme, settings?.uiAnimation ?? true);
  useLanguage(settings?.language);

  useEffect(() => {
    void loadSettings().then(setSettings);
  }, []);

  useEffect(() => {
    if (settings !== null) applyTheme(settings);
  }, [settings]);

  // Die Bewegungen dieses Fensters folgen der Einstellung hier, nicht der von Windows.
  const animated = settings?.uiAnimation ?? true;
  useEffect(() => {
    document.documentElement.dataset.uiMotion = animated ? 'on' : 'off';
  }, [animated]);

  // Wählt man im Tray eine andere Profilkategorie, ersetzt sie die Einstellungen von außen.
  useEffect(() => {
    const replaced = listen<Settings>('settings:replaced', (event) => {
      setSettings(event.payload);
    });
    return () => {
      void replaced.then((stop) => {
        stop();
      });
    };
  }, []);

  function change(next: Settings) {
    setSettings(next);
    void storeSettings(next);
  }

  function open(id: string, section: string | null = null) {
    setPage(id);
    setTarget(section);
    setQuery('');
  }

  if (settings === null) return null;

  // Alle Plugins mit eigener Seite stehen fest als Unterpunkte unter „Plugins“.
  const pagePlugins = plugins
    .filter((p) => p.permissions.includes('settingsPage'))
    .map((p) => ({ ...p, name: pluginName(p, i18n.language) }));
  const entries: NavEntry[] = PAGES.map((id) => ({
    id,
    title: t(`settings.pages.${id}`),
    icon: ICONS[id],
    children:
      id === 'plugins'
        ? pagePlugins.map((p) => ({
            id: p.id,
            title: p.name,
            icon: p.icon !== undefined && isIconName(p.icon) ? p.icon : ('plugin' as const),
            plugin: true,
          }))
        : [],
  }));

  // Wurde das offene Plugin entfernt, geht es unter „Plugins“ weiter.
  const plugin = pagePlugins.find((candidate) => candidate.id === page);
  const current = isProgramPage(page) || plugin !== undefined ? page : 'plugins';
  const title = isProgramPage(current) ? t(`settings.pages.${current}`) : (plugin?.name ?? '');
  const searching = query.trim() !== '';
  const props = { settings, change };

  return (
    <div className="settings-window">
      {sky !== null && <ThemeSky key={sky} theme={sky} />}
      <Sidebar
        themeSwitch={
          <UiThemeSwitch
            value={settings.uiTheme}
            onChange={(uiTheme) => {
              change({ ...settings, uiTheme });
            }}
          />
        }
        status={
          !triggerAvailable
            ? t('settings.status.noTrigger')
            : profile === ''
              ? t('settings.status.running')
              : t('settings.status.profile', { name: profile })
        }
        query={query}
        onSearch={setQuery}
        entries={entries}
        current={searching ? '' : current}
        onOpen={open}
      />
      <main className="content">
        {!settings.shortcutAsked && <ShortcutPrompt settings={settings} change={change} />}
        {searching ? (
          <SearchResults
            query={query}
            hits={search(query, t, pagePlugins)}
            onOpen={(hit) => {
              open(hit.page, hit.section);
            }}
          />
        ) : (
          <>
            <h1 className="crumbs">
              {plugin !== undefined && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      open('plugins');
                    }}
                  >
                    {t('settings.pages.plugins')}
                  </button>
                  <Icon name="chevron" />
                  <PluginIcon icon={plugin.icon} />
                </>
              )}
              {title}
              {plugin !== undefined && <span className="crumbs__badge">Plugin</span>}
            </h1>
            {(current === 'theme' || current === 'menu') && <PreviewCard settings={settings} />}
            {/* Der Schlüssel baut die Karten neu auf, damit beim Seitenwechsel die richtige offen ist. */}
            <MultipleSections value={settings.multipleSections}>
              <TargetSection key={`${current}/${target ?? ''}`} value={target}>
                {current === 'general' && <GeneralPage {...props} />}
                {current === 'programs' && <ProgramsPage {...props} />}
                {current === 'menu' && <MenuPage {...props} />}
                {current === 'theme' && <ThemePage {...props} />}
                {current === 'profiles' && <ProfilesPage {...props} />}
                {current === 'plugins' && <PluginsPage onOpen={open} />}
                {current === 'about' && <AboutPage {...props} />}
                {plugin !== undefined && (
                  <PluginFrame
                    // Neu aufbauen, wenn sich Sprache oder Karten-Verhalten ändern.
                    key={`${plugin.id}/${i18n.language}/${String(settings.multipleSections)}`}
                    plugin={plugin}
                    theme={theme}
                    animated={animated}
                    multiple={settings.multipleSections}
                  />
                )}
              </TargetSection>
            </MultipleSections>
          </>
        )}
      </main>
    </div>
  );
}

interface SearchResultsProps {
  readonly query: string;
  readonly hits: readonly Hit[];
  readonly onOpen: (hit: Hit) => void;
}

function SearchResults({ query, hits, onOpen }: SearchResultsProps) {
  const { t } = useTranslation();
  return (
    <>
      <h1 className="crumbs">{t('settings.search.heading', { query: query.trim() })}</h1>
      {hits.length === 0 ? (
        <p className="search-results__empty">{t('settings.search.nothing')}</p>
      ) : (
        <ul className="search-results">
          {hits.map((hit) => (
            <li key={`${hit.page}/${hit.section ?? ''}/${hit.label}`}>
              <button
                type="button"
                onClick={() => {
                  onOpen(hit);
                }}
              >
                {isProgramPage(hit.page) ? <Icon name={ICONS[hit.page]} /> : <PluginIcon />}
                <span>
                  {hit.label}
                  <small>{hit.path}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
