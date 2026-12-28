import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { completeOrder, moveInOrder } from '../../profiles/build-items.ts';
import { MENU_VIEWS, slicesOfView, type MenuView } from '../../profiles/views.ts';
import { isItemShown, isLastShown, withItemShown } from '../item-visibility.ts';
import { mergeSubsetOrder } from '../order-math.ts';
import { OrderPie } from '../OrderPie.tsx';
import { Section } from '../Section.tsx';
import { Segmented } from '../Segmented.tsx';
import { Toggle } from '../Toggle.tsx';
import type { PageProps } from './page-props.ts';

/** Ordnet die sichtbaren Felder neu; abgehakte behalten ihren Platz in der Liste. */
function keepHidden(all: readonly string[], reordered: readonly string[]): readonly string[] {
  const queue = [...reordered];
  return all.map((id) => (reordered.includes(id) ? (queue.shift() ?? id) : id));
}

/**
 * Besondere Felder und Reihenfolge der Stücke: die ganze Torte oder eine der drei Ansichten (Datei, freie Fläche,
 * Programm), im Kreis ziehen oder in der Liste mit den Pfeilen schieben. Die Reihenfolge ist eine
 * gemeinsame Liste; eine Ansicht ordnet nur ihre eigenen Stücke darin um.
 */
export function MenuPage({ settings, change }: PageProps) {
  const { t } = useTranslation();
  const [view, setView] = useState<MenuView>('all');
  // Welches Stück in der Liste berührt wird und welches zuletzt mit den Pfeilen bewegt wurde.
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const full = completeOrder(settings.sliceOrder);
  const only = slicesOfView(view);
  const shown = only === null ? full : full.filter((id) => only.includes(id));
  const visible = shown.filter((id) => isItemShown(settings, id));
  const total = full.filter((id) => isItemShown(settings, id)).length;

  // Gesperrte Haken erklärt ein Satz unter der Liste.
  const locked = shown.filter((id) => isLastShown(settings, id));

  function store(next: readonly string[]) {
    change({ ...settings, sliceOrder: mergeSubsetOrder(full, next) });
  }

  return (
    <>
      <Section id="special" icon="gear" title={t('settings.cards.special.title')} first>
        <Toggle
          label={t('settings.order.showSettings')}
          checked={settings.showSettingsItem}
          onChange={(showSettingsItem) => {
            change({ ...settings, showSettingsItem });
          }}
        />
        <Toggle
          label={t('settings.order.showMore')}
          checked={settings.showMoreItem}
          onChange={(showMoreItem) => {
            change({ ...settings, showMoreItem });
          }}
        />
        {!settings.showMoreItem && (
          <p className="note note--warn">
            {settings.nativeTrigger === 'none'
              ? t('settings.order.showMoreWarning')
              : t('settings.order.showMoreOff')}
          </p>
        )}
      </Section>
      <Section
        id="order"
        icon="drag"
        title={t('settings.cards.order.title')}
        value={t('settings.order.count', { shown: total, total: full.length })}
        hint={t('settings.order.hint')}
      >
        <div className="expander__block">
          <Segmented
            label={t('settings.order.views.label')}
            options={MENU_VIEWS.map((id) => ({
              value: id,
              title: t(`settings.order.views.${id}.title`),
            }))}
            selected={view}
            onSelect={(next) => {
              setView(next);
              setActiveId(null);
            }}
          />
          <p className="settings__note">
            {t(`settings.order.views.${view}.text`, { count: shown.length })}
          </p>
          <div className="settings__order-layout">
            <OrderPie
              order={visible}
              onChange={(next) => {
                store(keepHidden(shown, next));
              }}
              hoverId={hoverId}
              activeId={activeId}
            />
            <ol className="settings__order">
              {shown.map((id, index) => {
                const name = t(`desktop.menu.${id}`);
                const on = isItemShown(settings, id);
                return (
                  <li
                    key={id}
                    className={[id === activeId ? 'is-active' : '', on ? '' : 'is-hidden'].join(
                      ' ',
                    )}
                    onMouseEnter={() => {
                      setHoverId(id);
                    }}
                    onMouseLeave={() => {
                      setHoverId(null);
                    }}
                    onFocus={() => {
                      setHoverId(id);
                    }}
                    onBlur={() => {
                      setHoverId(null);
                    }}
                  >
                    <label className="order-check">
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={isLastShown(settings, id)}
                        aria-label={t('settings.order.show', { name })}
                        onChange={(event) => {
                          change(withItemShown(settings, id, event.target.checked));
                        }}
                      />
                    </label>
                    <span className="order-number">
                      {on ? `${String(visible.indexOf(id) + 1)}.` : '–'}
                    </span>
                    <span className="order-label">{name}</span>
                    <span className="settings__order-buttons">
                      <button
                        type="button"
                        disabled={index === 0}
                        aria-label={t('settings.order.up', { name })}
                        onClick={() => {
                          store(moveInOrder(shown, id, -1));
                          setActiveId(id);
                        }}
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        disabled={index === shown.length - 1}
                        aria-label={t('settings.order.down', { name })}
                        onClick={() => {
                          store(moveInOrder(shown, id, 1));
                          setActiveId(id);
                        }}
                      >
                        ▼
                      </button>
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          {locked.length > 0 && (
            <p role="status" className="note note--info">
              {t('settings.order.locked', {
                names: locked.map((id) => t(`desktop.menu.${id}`)).join(', '),
              })}
            </p>
          )}
          <button
            type="button"
            className="settings__reset"
            onClick={() => {
              change({ ...settings, sliceOrder: [] });
            }}
          >
            {t('settings.order.reset')}
          </button>
        </div>
      </Section>
    </>
  );
}
