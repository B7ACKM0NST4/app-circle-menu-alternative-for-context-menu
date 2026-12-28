import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScreenPoint } from '../pie-menu/pie-geometry.ts';
import { PieMenu } from '../pie-menu/PieMenu.tsx';
import {
  buildItems,
  completeOrder,
  type MenuContext,
  type NewType,
  type PieAction,
} from '../profiles/build-items.ts';
import { modelToPie } from '../plugins/model-to-pie.tsx';
import { usePluginMenu } from '../plugins/use-plugin-menu.ts';
import { launchInstalledApp } from '../settings/plugins-api.ts';
import { dividerColorOf } from '../settings/divider-color.ts';
import { isItemShown } from '../settings/item-visibility.ts';
import { speedOf } from '../settings/settings-api.ts';
import { effectiveScales } from '../settings/size-math.ts';
import { useLanguage } from '../use-language.ts';
import { useLiveSettings } from '../settings/use-live-settings.ts';
import { useExampleBrowsers } from './use-example-browsers.tsx';

type OpenPayload = ScreenPoint & MenuContext;

interface OpenMenu {
  readonly payload: OpenPayload;
  // Ein neuer Wert baut die Torte neu auf, auch wenn sie schon offen war.
  readonly serial: number;
}

function runAction(action: PieAction) {
  void invoke('run_action', { action });
}

function runFromPlugin(path: string) {
  void launchInstalledApp(path);
}

/**
 * Inhalt des durchsichtigen Overlay-Fensters. Rust öffnet und schließt das Fenster und meldet, was
 * unter der Maus liegt; hier werden die passenden Stücke an der Mausposition gezeichnet.
 */
export function OverlayApp() {
  const { t } = useTranslation();
  const settings = useLiveSettings();
  useLanguage(settings?.language);
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [newTypes, setNewTypes] = useState<readonly NewType[]>([]);

  // Die Liste ändert sich selten; sie wird einmal beim Start gelesen, nicht bei jedem Öffnen.
  useEffect(() => {
    void invoke<NewType[]>('list_new_types').then(setNewTypes);
  }, []);

  useEffect(() => {
    let serial = 0;
    const opened = listen<OpenPayload>('pie:open', (event) => {
      serial += 1;
      setMenu({ payload: event.payload, serial });
    });
    const closed = listen('pie:close', () => {
      setMenu(null);
    });
    return () => {
      void opened.then((stop) => {
        stop();
      });
      void closed.then((stop) => {
        stop();
      });
    };
  }, []);

  const scales = effectiveScales(
    settings?.size ?? 100,
    settings?.labelSize ?? 100,
    settings?.sizeFollowsLabel ?? false,
  );
  const order = useMemo(() => completeOrder(settings?.sliceOrder ?? []), [settings]);
  const items = useMemo(
    () =>
      menu === null
        ? []
        : buildItems(
            menu.payload,
            t,
            runAction,
            order,
            settings?.showSettingsItem ?? false,
            settings?.showMoreItem ?? true,
            newTypes,
          ).filter((item) => settings === null || isItemShown(settings, item.id)),
    [menu, t, order, settings, newTypes],
  );

  // Programme in der Tortenmitte kommen nur noch aus einem Plugin.
  const plugin = usePluginMenu();
  const favorites = useMemo(
    () => (plugin === null ? undefined : modelToPie(plugin.model, runFromPlugin, plugin.icons)),
    [plugin],
  );
  const examples = useExampleBrowsers(settings?.devThirdRing ?? false);

  const close = useCallback(() => {
    setMenu(null);
    void invoke('hide_overlay');
  }, []);

  return (
    <div
      className="overlay"
      onContextMenu={(event) => {
        event.preventDefault();
      }}
    >
      {menu !== null && (
        <PieMenu
          key={menu.serial}
          at={{ x: menu.payload.x, y: menu.payload.y }}
          items={items}
          apps={favorites?.apps}
          appsRoot={favorites?.root}
          outerItems={examples}
          appsNav={plugin?.model.nav}
          label={t('desktop.menu.label')}
          animation={settings?.animation}
          exitAnimation={settings?.exitAnimation}
          ringText={settings?.ringText}
          appsLook={plugin?.model.ringLook}
          ringTextSize={settings?.ringTextSize}
          ringTextFit={settings?.ringTextFit}
          textColor={settings?.textColor}
          textOutline={settings?.textOutline}
          display={settings?.sliceDisplay}
          layout={settings?.sliceLayout}
          scale={scales.pie}
          labelScale={scales.label}
          iconScale={(settings?.iconSize ?? 100) / 100}
          appsIconScale={
            plugin?.model.iconSize === undefined ? undefined : plugin.model.iconSize / 100
          }
          opacity={(settings?.opacity ?? 100) / 100}
          contentOpacity={(settings?.contentOpacity ?? 100) / 100}
          dividers={settings?.sliceDividers ?? false}
          dividerWidth={settings?.sliceDividerWidth}
          dividerColor={dividerColorOf(settings)}
          animateAlways={settings?.animateAlways ?? false}
          animationSpeed={settings === null ? 100 : speedOf(settings)}
          onClose={close}
        />
      )}
    </div>
  );
}
