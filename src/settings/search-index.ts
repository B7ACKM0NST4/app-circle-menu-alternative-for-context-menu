/** Seiten des Programms in der Reihenfolge der Seitenleiste. */
export const PAGES = [
  'general',
  'programs',
  'menu',
  'theme',
  'profiles',
  'plugins',
  'about',
] as const;

export type ProgramPage = (typeof PAGES)[number];

interface SearchEntry {
  readonly page: ProgramPage;
  // `null`: die Seite selbst.
  readonly section: string | null;
  readonly labelKey: string;
}

// Je Karte ihre Überschrift und die Einstellungen darin, nach denen man suchen könnte.
const SECTIONS: readonly [ProgramPage, string, readonly string[]][] = [
  [
    'general',
    'trigger',
    [
      'settings.generalTabs.trigger',
      'settings.choice.middleButton.title',
      'settings.choice.rightHold.title',
      'settings.choice.rightClick.title',
      'settings.choice.xButton1.title',
      'settings.choice.xButton2.title',
      'settings.choice.hotkey.title',
      'settings.choice.hotkeyMouse.title',
      'settings.desktopRightClick.option',
      'settings.holdMs',
    ],
  ],
  [
    'general',
    'language',
    ['settings.language.title', 'settings.language.de.title', 'settings.language.en.title'],
  ],
  ['general', 'windows', ['settings.cards.windows.title']],
  [
    'general',
    'start',
    ['settings.generalTabs.start', 'settings.autostart', 'shortcut.option', 'settings.quit'],
  ],
  ['general', 'cards', ['settings.sections.title', 'settings.sections.multiple']],
  ['general', 'reset', ['settings.reset.title', 'settings.reset.button']],
  ['programs', 'always', ['settings.cards.always.title']],
  ['programs', 'system', ['settings.programs.systemTab']],
  ['programs', 'other', ['settings.programs.otherTab']],
  [
    'menu',
    'special',
    ['settings.cards.special.title', 'settings.order.showSettings', 'settings.order.showMore'],
  ],
  ['menu', 'order', ['settings.cards.order.title', 'settings.order.reset']],
  ['theme', 'theme', ['settings.theme.legend', 'settings.theme.system']],
  [
    'theme',
    'shape',
    ['settings.appearance.tabs.shape', 'settings.display.legend', 'settings.layout.legend'],
  ],
  ['theme', 'ringText', ['settings.appearance.tabs.ringText', 'settings.ringText.legend']],
  [
    'theme',
    'size',
    [
      'settings.pages.size',
      'settings.sizes.menu',
      'settings.sizes.label',
      'settings.sizes.icon',
      'settings.sizes.opacity',
      'settings.sizes.contentOpacity',
      'settings.size.followsLabel',
    ],
  ],
  ['theme', 'dividers', ['settings.appearance.tabs.dividers', 'settings.sizes.width']],
  [
    'theme',
    'animation',
    ['settings.appearance.tabs.animation', 'settings.animation.exit.label', 'settings.sizes.speed'],
  ],
  ['profiles', 'list', ['settings.profilesTabs.profiles']],
  ['profiles', 'folder', ['settings.profilesTabs.folder']],
  ['plugins', 'install', ['settings.cards.install.title']],
  ['plugins', 'installed', ['settings.plugins.installed']],
  ['about', 'author', ['settings.cards.author.title', 'about.discord', 'about.profile']],
  ['about', 'info', ['settings.cards.info.title', 'about.version']],
  ['about', 'dev', ['about.tabs.dev']],
];

const ENTRIES: readonly SearchEntry[] = [
  ...PAGES.map((page) => ({ page, section: null, labelKey: `settings.pages.${page}` })),
  ...SECTIONS.flatMap(([page, section, keys]) =>
    keys.map((labelKey) => ({ page, section, labelKey })),
  ),
];

export interface Hit {
  // Bereich des Programms oder Kennung eines Plugins.
  readonly page: string;
  readonly section: string | null;
  readonly label: string;
  readonly path: string;
}

const MAX_HITS = 20;

export function search(
  query: string,
  t: (key: string) => string,
  plugins: readonly { readonly id: string; readonly name: string }[] = [],
): Hit[] {
  const needle = query.trim().toLocaleLowerCase();
  if (needle === '') return [];
  const own: Hit[] = ENTRIES.map(({ page, section, labelKey }) => ({
    page,
    section,
    label: t(labelKey),
    path: t(`settings.pages.${page}`),
  }));
  const pages: Hit[] = plugins.map(({ id, name }) => ({
    page: id,
    section: null,
    label: name,
    path: t('settings.pages.plugins'),
  }));
  return [...own, ...pages]
    .filter(({ label, path }) => `${path} ${label}`.toLocaleLowerCase().includes(needle))
    .slice(0, MAX_HITS);
}
