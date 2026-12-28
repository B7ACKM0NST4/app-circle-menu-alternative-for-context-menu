import { invoke } from '@tauri-apps/api/core';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { AppLogo } from '../AppLogo.tsx';
import { ACTION_ICONS } from '../pie-menu/action-icons.tsx';
import type { PieMenuItem } from '../pie-menu/PieMenu.tsx';
import { PieSlices } from '../pie-menu/PieSlices.tsx';
import '../pie-menu/PieMenu.css';
import { completeOrder } from '../profiles/build-items.ts';
import { slicesOfView } from '../profiles/views.ts';
import { dividerColorOf } from './divider-color.ts';
import { Icon } from './Icon.tsx';
import { isItemShown } from './item-visibility.ts';
import type { Settings } from './settings-api.ts';
import { BASE_PIE_SIZE, effectiveScales } from './size-math.ts';

// Breite, die der Kreis in der Bildspalte höchstens bekommt (Spalte 340 px abzüglich Rand).
const STAGE = 300;

/** Große Vorschau über den Karten: Der Kreis sieht aus wie mit den aktuellen Einstellungen. */
export function PreviewCard({ settings }: { readonly settings: Settings }) {
  const { t } = useTranslation();
  const inFileView = slicesOfView('file') ?? [];
  const items: PieMenuItem[] = completeOrder(settings.sliceOrder)
    .filter((id) => inFileView.includes(id))
    .filter((id) => isItemShown(settings, id))
    .map((id) => ({ id, label: t(`desktop.menu.${id}`), icon: ACTION_ICONS[id]?.() ?? null }));
  // Größere Einstellung, größerer Kreis, aber nie breiter als die Spalte.
  const width = STAGE * Math.min(1, 0.7 + settings.size / 400);
  const scale = width / BASE_PIE_SIZE;
  const scales = effectiveScales(settings.size, settings.labelSize, settings.sizeFollowsLabel);
  const style = {
    '--pie-scale': scale,
    '--label-scale': (scales.label * scale) / scales.pie,
    '--icon-scale': settings.iconSize / 100,
    '--pie-opacity': `${String(settings.opacity)}%`,
    '--pie-content-opacity': `${String(settings.contentOpacity)}%`,
    '--pie-text-color': settings.textColor,
  } as CSSProperties;
  const theme =
    settings.themeMode === 'system'
      ? t('settings.theme.system')
      : t(`settings.theme.${settings.theme}`);

  return (
    <section className="preview-card" aria-label={t('settings.preview.label')}>
      <div className="preview-card__stage pie-colors" aria-hidden="true">
        <div style={{ width, height: width }}>
          <div
            className="pie-menu pie-menu--preview"
            data-animation="none"
            data-display={settings.sliceDisplay}
            data-layout={settings.sliceLayout}
            data-text-color={settings.textColor ? '' : undefined}
            data-outline={settings.textOutline ? undefined : 'off'}
            data-dividers={settings.sliceDividers ? 'on' : undefined}
            style={style}
          >
            <PieSlices
              className="pie-menu__pie pie-menu__pie--main"
              label=""
              items={items}
              dividerWidth={settings.sliceDividers ? settings.sliceDividerWidth : undefined}
              dividerColor={settings.sliceDividers ? dividerColorOf(settings) : undefined}
              openId={null}
              text={{
                mode: settings.sliceDisplay === 'icons' ? 'inside' : settings.ringText,
                size: settings.ringTextSize,
                fit: settings.ringTextFit,
              }}
              onChoose={() => undefined}
              core={{
                label: '',
                icon: <AppLogo className="pie-menu__core-logo" />,
                onClick: () => undefined,
              }}
            />
          </div>
        </div>
      </div>
      <div>
        <h3>{t('settings.preview.title', { theme, percent: settings.size })}</h3>
        <p>{t('settings.preview.text')}</p>
        <button
          type="button"
          className="btn-solid"
          title={t('settings.tryPie.hint')}
          onClick={() => {
            void invoke('try_pie');
          }}
        >
          <Icon name="pie" />
          {t('settings.tryPie.button')}
        </button>
      </div>
    </section>
  );
}
