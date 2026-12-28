import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { AppLogo } from '../../AppLogo.tsx';
import { useTranslation } from 'react-i18next';
import type { PieMenuItem } from '../../pie-menu/PieMenu.tsx';
import { ACTION_ICONS } from '../../pie-menu/action-icons.tsx';
import { PieSlices } from '../../pie-menu/PieSlices.tsx';
import '../../pie-menu/PieMenu.css';
import {
  BASE_PIE_SIZE,
  clampPercent,
  effectiveScales,
  ICON_SIZE_RANGE,
  LABEL_SIZE_RANGE,
  MENU_SIZE_RANGE,
  OPACITY_RANGE,
  percentFromDrag,
} from '../size-math.ts';
import { DesktopSamples } from '../DesktopSamples.tsx';
import { Slider } from '../Slider.tsx';
import { Toggle } from '../Toggle.tsx';
import type { PageProps } from './page-props.ts';

const PREVIEW_ACTIONS = ['copy', 'cut', 'paste', 'rename', 'delete', 'properties'] as const;
const CORNERS = ['nw', 'ne', 'sw', 'se'] as const;

/** Größe der Torte, der Beschriftung und Deckkraft der Stücke, mit Vorschau und Ziehgriffen an den vier Ecken. */
export function SizePage({ settings, change }: PageProps) {
  const { t } = useTranslation();
  // Beim Ziehen zeigt nur die Vorschau den neuen Wert; gespeichert wird erst beim Loslassen.
  const [dragSize, setDragSize] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const size = dragSize ?? settings.size;

  const items: PieMenuItem[] = PREVIEW_ACTIONS.map((id) => ({
    id,
    label: t(`desktop.menu.${id}`),
    icon: ACTION_ICONS[id]?.() ?? null,
  }));
  const scales = effectiveScales(size, settings.labelSize, settings.sizeFollowsLabel);
  const previewStyle = {
    '--pie-scale': scales.pie,
    '--label-scale': scales.label,
    '--icon-scale': settings.iconSize / 100,
    '--pie-opacity': `${String(settings.opacity)}%`,
    '--pie-content-opacity': `${String(settings.contentOpacity)}%`,
  } as CSSProperties;

  function dragTo(event: PointerEvent<HTMLElement>) {
    const stage = stageRef.current;
    if (stage === null || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = stage.getBoundingClientRect();
    setDragSize(
      percentFromDrag(
        event.clientX - (box.left + box.width / 2),
        event.clientY - (box.top + box.height / 2),
      ),
    );
  }

  function endDrag(event: PointerEvent<HTMLElement>) {
    event.currentTarget.releasePointerCapture(event.pointerId);
    if (dragSize !== null) change({ ...settings, size: dragSize });
    setDragSize(null);
  }

  return (
    <>
      <p className="settings__note expander__block">{t('settings.size.hint')}</p>
      <div className="size-stage pie-colors" ref={stageRef}>
        <DesktopSamples />
        <div className="size-frame" style={{ width: BASE_PIE_SIZE * scales.pie }}>
          <div
            className="pie-menu pie-menu--preview"
            data-animation="none"
            data-display={settings.sliceDisplay}
            data-layout={settings.sliceLayout}
            data-dividers={settings.sliceDividers ? 'on' : undefined}
            style={previewStyle}
          >
            <PieSlices
              className="pie-menu__pie pie-menu__pie--main"
              label={t('desktop.menu.label')}
              items={items}
              openId={null}
              onChoose={() => undefined}
              core={{
                label: t('desktop.menu.close'),
                icon: <AppLogo className="pie-menu__core-logo" />,
                onClick: () => undefined,
              }}
            />
          </div>
          {CORNERS.map((corner) => (
            <span
              key={corner}
              aria-hidden="true"
              className={`size-handle size-handle--${corner}`}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={dragTo}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            />
          ))}
        </div>
      </div>

      <Slider
        label={t('settings.sizes.menu')}
        value={size}
        min={MENU_SIZE_RANGE.min}
        max={MENU_SIZE_RANGE.max}
        unit="%"
        onChange={(value) => {
          change({ ...settings, size: clampPercent(value, MENU_SIZE_RANGE) });
        }}
      />
      <Slider
        label={t('settings.sizes.label')}
        value={settings.labelSize}
        min={LABEL_SIZE_RANGE.min}
        max={LABEL_SIZE_RANGE.max}
        unit="%"
        onChange={(value) => {
          change({ ...settings, labelSize: clampPercent(value, LABEL_SIZE_RANGE) });
        }}
      />
      <Slider
        label={t('settings.sizes.icon')}
        value={settings.iconSize}
        min={ICON_SIZE_RANGE.min}
        max={ICON_SIZE_RANGE.max}
        unit="%"
        onChange={(value) => {
          change({ ...settings, iconSize: clampPercent(value, ICON_SIZE_RANGE) });
        }}
      />
      <Toggle
        label={t('settings.size.followsLabel')}
        hint={t('settings.size.followsLabelHint')}
        checked={settings.sizeFollowsLabel}
        onChange={(sizeFollowsLabel) => {
          change({ ...settings, sizeFollowsLabel });
        }}
      />
      <Slider
        label={t('settings.sizes.opacity')}
        value={settings.opacity}
        min={OPACITY_RANGE.min}
        max={OPACITY_RANGE.max}
        unit="%"
        onChange={(value) => {
          change({ ...settings, opacity: clampPercent(value, OPACITY_RANGE) });
        }}
      />
      <Slider
        label={t('settings.sizes.contentOpacity')}
        value={settings.contentOpacity}
        min={OPACITY_RANGE.min}
        max={OPACITY_RANGE.max}
        unit="%"
        onChange={(value) => {
          change({ ...settings, contentOpacity: clampPercent(value, OPACITY_RANGE) });
        }}
      />
      <div className="row">
        <button
          type="button"
          onClick={() => {
            change({
              ...settings,
              size: 100,
              labelSize: 100,
              iconSize: 100,
              sizeFollowsLabel: false,
              opacity: 100,
              contentOpacity: 100,
            });
          }}
        >
          {t('settings.size.reset')}
        </button>
      </div>
    </>
  );
}
