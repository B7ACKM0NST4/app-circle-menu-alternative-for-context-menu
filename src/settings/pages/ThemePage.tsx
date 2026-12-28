import { moveRadioSelection } from '../radio-keys.ts';
import { useTranslation } from 'react-i18next';
import type { CSSProperties } from 'react';
import { DIVIDER_WIDTH_MAX, DIVIDER_WIDTH_MIN } from '../../pie-menu/pie-geometry.ts';
import { CommitColorInput } from '../CommitColorInput.tsx';
import { dividerColorOf } from '../divider-color.ts';
import { MiniPie } from '../MiniPie.tsx';
import { RingTextPreview } from '../RingTextPreview.tsx';
import { RingTextSettings } from '../RingTextSettings.tsx';
import { Section } from '../Section.tsx';
import { Segmented } from '../Segmented.tsx';
import { Slider } from '../Slider.tsx';
import { Toggle } from '../Toggle.tsx';
import type { PieAnimation, PieExit } from '../../pie-menu/PieMenu.tsx';
import {
  ANIMATIONS,
  DISPLAYS,
  EXITS,
  LAYOUTS,
  speedOf,
  THEMES,
  type ThemeName,
} from '../settings-api.ts';
import { DURATION_STOPS, durationOf, speedForDuration } from '../animation-duration.ts';
import { StepSlider } from '../StepSlider.tsx';
import type { PageProps } from './page-props.ts';
import { SizePage } from './SizePage.tsx';

// Vorschaufarben (Hintergrund, Fläche, Akzent); müssen zu theme.css passen.
const PREVIEW: Record<ThemeName, readonly [string, string, string]> = {
  light: ['#ffffff', '#f3f3f3', '#0067c0'],
  dark: ['#202020', '#2b2b2b', '#60cdff'],
  ocean: ['#0b1e33', '#12304d', '#4cc9f0'],
  forest: ['#10231a', '#183326', '#7bd88f'],
  sunset: ['#2a1530', '#40213f', '#ff9e64'],
  dracula: ['#282a36', '#44475a', '#bd93f9'],
  nord: ['#2e3440', '#3b4252', '#88c0d0'],
  monokai: ['#272822', '#3e3d32', '#a6e22e'],
  gruvbox: ['#282828', '#3c3836', '#fabd2f'],
};

/** Aussehen in Karten: Theme, Anzeige, Größe, Trennstriche und Animation. */
export function ThemePage({ settings, change }: PageProps) {
  const { t } = useTranslation();
  // Hat Windows „Animationen anzeigen“ aus, bleibt der echte Kreis still, solange nichts anderes gewählt ist.
  const systemCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const themeName =
    settings.themeMode === 'system'
      ? t('settings.theme.system')
      : t(`settings.theme.${settings.theme}`);

  return (
    <>
      <Section
        id="theme"
        icon="palette"
        title={t('settings.cards.theme.title')}
        hint={t('settings.cards.theme.hint')}
        value={themeName}
      >
        <ThemeChoice settings={settings} change={change} />
      </Section>

      <Section id="shape" icon="eye" title={t('settings.appearance.tabs.shape')}>
        <div className="row">
          <span className="row-text row-label">{t('settings.display.legend')}</span>
          <Segmented
            label={t('settings.display.legend')}
            options={DISPLAYS.map((value) => ({ value, title: t(`settings.display.${value}`) }))}
            selected={settings.sliceDisplay}
            onSelect={(sliceDisplay) => {
              change({ ...settings, sliceDisplay });
            }}
          />
        </div>
        <p className="settings__note expander__block">{t('settings.display.hint')}</p>
        <div className="row">
          <span className="row-text row-label">{t('settings.layout.legend')}</span>
          <Segmented
            label={t('settings.layout.legend')}
            options={LAYOUTS.map((value) => ({ value, title: t(`settings.layout.${value}`) }))}
            selected={settings.sliceLayout}
            onSelect={(sliceLayout) => {
              change({ ...settings, sliceLayout });
            }}
          />
        </div>
      </Section>

      <Section id="ringText" icon="eye" title={t('settings.appearance.tabs.ringText')}>
        <div className="expander__block">
          <RingTextSettings
            look={settings}
            onChange={(look) => {
              change({ ...settings, ...look });
            }}
            hint={t('settings.ringText.hint')}
            preview={
              <RingTextPreview
                mode={settings.ringText}
                size={settings.ringTextSize}
                fit={settings.ringTextFit}
                iconSize={settings.iconSize}
              />
            }
          />
        </div>
      </Section>

      <Section
        id="size"
        icon="size"
        title={t('settings.pages.size')}
        value={`${String(settings.size)} %`}
      >
        <SizePage settings={settings} change={change} />
      </Section>

      <Section
        id="dividers"
        icon="divider"
        title={t('settings.appearance.tabs.dividers')}
        value={t(settings.sliceDividers ? 'settings.on' : 'settings.off')}
      >
        <DividerSettings settings={settings} change={change} />
      </Section>

      <Section
        id="animation"
        icon="motion"
        title={t('settings.appearance.tabs.animation')}
        value={t(`settings.animation.${settings.animation}`).replace(/ \(.*\)$/, '')}
      >
        <label className="row">
          <span className="row-text row-label">{t('settings.animation.legend')}</span>
          <select
            value={settings.animation}
            onChange={(event) => {
              change({ ...settings, animation: event.target.value as PieAnimation });
            }}
          >
            {ANIMATIONS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`settings.animation.${kind}`)}
              </option>
            ))}
          </select>
        </label>
        {/* „Aus“ hat kein Tempo; der Regler bliebe dort ohne Wirkung und zeigte nur 100 %. */}
        {settings.animation !== 'none' && (
          <>
            <StepSlider
              label={t('settings.sizes.speed')}
              stops={DURATION_STOPS}
              value={durationOf(settings.animation, speedOf(settings))}
              unit="ms"
              onChange={(ms) => {
                if (settings.animation === 'none') return;
                change({
                  ...settings,
                  animationSpeeds: {
                    ...settings.animationSpeeds,
                    [settings.animation]: speedForDuration(settings.animation, ms),
                  },
                });
              }}
            />
            <p className="settings__note">{t('settings.animation.durationHint')}</p>
          </>
        )}
        {settings.animation !== 'none' && systemCalm && !settings.animateAlways && (
          <p role="alert" className="note note--warn">
            {t('settings.animation.calmWarning')}
          </p>
        )}
        <label className="row">
          <span className="row-text">
            <span className="row-label">{t('settings.animation.exit.label')}</span>
            <span className="row-hint">{t('settings.animation.exit.hint')}</span>
          </span>
          <select
            value={settings.exitAnimation}
            onChange={(event) => {
              change({ ...settings, exitAnimation: event.target.value as PieExit });
            }}
          >
            {EXITS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`settings.animation.exit.${kind}`)}
              </option>
            ))}
          </select>
        </label>
        <Toggle
          label={t('settings.animation.always')}
          checked={settings.animateAlways}
          onChange={(animateAlways) => {
            change({ ...settings, animateAlways });
          }}
        />
        <Toggle
          label={t('settings.animation.ui')}
          checked={settings.uiAnimation}
          onChange={(uiAnimation) => {
            change({ ...settings, uiAnimation });
          }}
        />
      </Section>
    </>
  );
}

const DIVIDER_COLOR_MODES = ['transparent', 'theme', 'custom'] as const;

/** Trennstriche: an oder aus, Dicke und Farbe (durchsichtig, Farbe des Themes oder eigene). */
function DividerSettings({ settings, change }: PageProps) {
  const { t } = useTranslation();
  return (
    <>
      <Toggle
        label={t('settings.dividers.label')}
        hint={t('settings.dividers.hint')}
        checked={settings.sliceDividers}
        onChange={(sliceDividers) => {
          change({ ...settings, sliceDividers });
        }}
      />
      {settings.sliceDividers && (
        <>
          <Slider
            label={t('settings.sizes.width')}
            value={settings.sliceDividerWidth}
            min={DIVIDER_WIDTH_MIN}
            max={DIVIDER_WIDTH_MAX}
            unit="px"
            onChange={(sliceDividerWidth) => {
              change({ ...settings, sliceDividerWidth });
            }}
          />
          <div className="expander__block">
            <p className="settings__note">{t('settings.dividers.colorHint')}</p>
            {DIVIDER_COLOR_MODES.map((mode) => (
              <label key={mode} className="settings__option">
                <input
                  type="radio"
                  name="divider-color"
                  checked={settings.sliceDividerColorMode === mode}
                  onChange={() => {
                    change({ ...settings, sliceDividerColorMode: mode });
                  }}
                />
                {t(`settings.dividers.color.${mode}`)}
              </label>
            ))}
            {settings.sliceDividerColorMode === 'custom' && (
              <CommitColorInput
                value={settings.sliceDividerColor}
                label={t('settings.dividers.color.pick')}
                onCommit={(color) => {
                  change({ ...settings, sliceDividerColor: color });
                }}
              />
            )}
            <div className="pie-colors">
              <MiniPie
                display="both"
                layout={settings.sliceLayout}
                animation="none"
                dividers
                dividerWidth={settings.sliceDividerWidth}
                dividerColor={dividerColorOf(settings)}
              />
            </div>
          </div>
        </>
      )}
    </>
  );
}

function ThemeChoice({ settings, change }: PageProps) {
  const { t } = useTranslation();
  const manual = settings.themeMode === 'manual';
  return (
    <>
      <Toggle
        label={t('settings.theme.system')}
        hint={t('settings.theme.systemHint')}
        checked={!manual}
        onChange={(follow) => {
          change({ ...settings, themeMode: follow ? 'system' : 'manual' });
        }}
      />
      <div
        className="theme-grid"
        role="radiogroup"
        onKeyDown={moveRadioSelection}
        aria-label={t('settings.theme.legend')}
      >
        {THEMES.map((name) => {
          const [background, surface, accent] = PREVIEW[name];
          const style = {
            '--t-bg': background,
            '--t-slice': surface,
            '--t-accent': accent,
          } as CSSProperties;
          return (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={manual && settings.theme === name}
              className="theme-card"
              style={style}
              onClick={() => {
                change({ ...settings, themeMode: 'manual', theme: name });
              }}
            >
              <span className="theme-card__preview" aria-hidden="true">
                <span className="theme-card__pie" />
              </span>
              {t(`settings.theme.${name}`)}
            </button>
          );
        })}
      </div>
    </>
  );
}
