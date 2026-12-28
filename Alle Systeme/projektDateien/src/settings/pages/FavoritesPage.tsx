import { useTranslation } from 'react-i18next';
import { AppWindowIcon } from '../../pie-menu/action-icons.tsx';
import { FavoriteApps } from '../FavoriteApps.tsx';
import { FavoriteCategories } from '../FavoriteCategories.tsx';
import { FavoritesNavChoice } from '../FavoritesNavChoice.tsx';
import { MiniPie } from '../MiniPie.tsx';
import { Section } from '../Section.tsx';
import { favoritesLook, ringLookOf } from '../ring-look.ts';
import { RingTextSettings } from '../RingTextSettings.tsx';
import { TwoRingPreview } from '../TwoRingPreview.tsx';
import { clampPercent, ICON_SIZE_RANGE } from '../size-math.ts';
import { Slider } from '../Slider.tsx';
import { Toggle } from '../Toggle.tsx';
import type { PageProps } from './page-props.ts';

/** Seite der Own Apps: je Thema eine Karte; die erste schaltet sie ein. */
export function FavoritesPage({ settings, change }: PageProps) {
  const { t } = useTranslation();
  const ownLook = favoritesLook(settings);

  return (
    <>
      <Section id="center" icon="apps" title={t('settings.favorites.cards.center')} first>
        <Toggle
          label={t('settings.favorites.enable')}
          hint={t('settings.favorites.hint')}
          checked={settings.favoritesEnabled}
          onChange={(favoritesEnabled) => {
            change({ ...settings, favoritesEnabled });
          }}
        />
      </Section>
      {settings.favoritesEnabled && (
        <>
          <Section id="categories" icon="folder" title={t('settings.favorites.tabs.categories')}>
            <Toggle
              label={t('settings.favorites.categoriesEnable')}
              hint={t('settings.favorites.categories.explain')}
              checked={settings.favoritesCategoriesEnabled}
              onChange={(favoritesCategoriesEnabled) => {
                change({ ...settings, favoritesCategoriesEnabled });
              }}
            />
            {settings.favoritesCategoriesEnabled && (
              <div className="expander__block">
                <FavoriteCategories settings={settings} change={change} />
              </div>
            )}
          </Section>
          <Section id="apps" icon="apps" title={t('settings.favorites.tabs.apps')}>
            <Toggle
              label={t('settings.favorites.icons')}
              checked={settings.favoriteIcons}
              onChange={(favoriteIcons) => {
                change({ ...settings, favoriteIcons });
              }}
            />
            <Toggle
              label={t('settings.favorites.markDuplicates')}
              checked={settings.favoritesMarkDuplicates}
              onChange={(favoritesMarkDuplicates) => {
                change({ ...settings, favoritesMarkDuplicates });
              }}
            />
            <Toggle
              label={t('settings.favorites.ownIconSize')}
              checked={typeof settings.favoritesIconSize === 'number'}
              onChange={(own) => {
                change({ ...settings, favoritesIconSize: own ? 100 : null });
              }}
            />
            {typeof settings.favoritesIconSize === 'number' && (
              <Slider
                label={t('settings.sizes.icon')}
                value={settings.favoritesIconSize}
                min={ICON_SIZE_RANGE.min}
                max={ICON_SIZE_RANGE.max}
                unit="%"
                onChange={(value) => {
                  change({
                    ...settings,
                    favoritesIconSize: clampPercent(value, ICON_SIZE_RANGE),
                  });
                }}
              />
            )}
            <figure className="icon-size-preview pie-colors">
              <MiniPie
                display="both"
                layout="center"
                animation="none"
                items={(['sampleOne', 'sampleTwo', 'sampleThree'] as const).map((key) => ({
                  id: key,
                  label: t(`settings.favorites.nav.${key}`),
                  icon: <AppWindowIcon />,
                }))}
                iconScale={(settings.favoritesIconSize ?? settings.iconSize) / 100}
              />
              <figcaption className="settings__note">
                {t('settings.favorites.iconPreview', {
                  percent: settings.favoritesIconSize ?? settings.iconSize,
                })}
              </figcaption>
            </figure>
            <div className="expander__block">
              <FavoriteApps settings={settings} change={change} />
            </div>
          </Section>
          <Section id="back" icon="back" title={t('settings.favorites.nav.legend')}>
            <div className="expander__block">
              <FavoritesNavChoice settings={settings} change={change} />
            </div>
          </Section>
          <Section
            id="ringText"
            icon="eye"
            title={t('settings.appearance.tabs.ringText')}
            // Ohne Kategorien stehen die Programme im ersten Ring; einen zweiten gibt es dann nicht.
            disabled={!settings.favoritesCategoriesEnabled}
            {...(settings.favoritesCategoriesEnabled
              ? {}
              : { hint: t('settings.favorites.ringText.needsCategories') })}
          >
            <div className="expander__block">
              <RingTextSettings
                look={ownLook ?? ringLookOf(settings)}
                onChange={(favoritesRingLook) => {
                  change({ ...settings, favoritesRingLook, favoritesRingText: null });
                }}
                hint={t('settings.favorites.ringText.hint')}
                preview={
                  <TwoRingPreview
                    settings={settings}
                    look={ownLook ?? ringLookOf(settings)}
                    iconSize={settings.favoritesIconSize ?? settings.iconSize}
                  />
                }
              />
              {ownLook !== undefined && (
                <button
                  type="button"
                  className="btn-small"
                  onClick={() => {
                    change({ ...settings, favoritesRingLook: null, favoritesRingText: null });
                  }}
                >
                  {t('settings.favorites.ringText.appearance')}
                </button>
              )}
            </div>
          </Section>
        </>
      )}
    </>
  );
}
