import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { AppLogo } from '../AppLogo.tsx';
import { useTranslation } from 'react-i18next';
import { ACTION_ICONS } from '../pie-menu/action-icons.tsx';
import type { PieMenuItem } from '../pie-menu/PieMenu.tsx';
import { PieSlices } from '../pie-menu/PieSlices.tsx';
import '../pie-menu/PieMenu.css';
import { moveToIndex, sliceIndexAt } from './order-math.ts';
import { BASE_PIE_SIZE } from './size-math.ts';

// Alle Stücke passen nur mit etwas Vergrößerung lesbar in den Kreis.
const SCALE = 1.2;

interface OrderPieProps {
  readonly order: readonly string[];
  readonly onChange: (order: readonly string[]) => void;
  // Das Stück, über dem die Maus in der Liste steht; leuchtet in der Torte mit.
  readonly hoverId?: string | null | undefined;
  // Das Stück, das mit den Pfeilen verschoben wurde; bekommt eine eigene Farbe.
  readonly activeId?: string | null | undefined;
}

interface Drag {
  readonly id: string;
  readonly order: readonly string[];
}

/**
 * Die Torte mit allen Stücken zum Umsortieren: ein Stück anfassen und an eine andere Stelle im
 * Kreis ziehen. Die anderen rücken dabei gleich nach; gespeichert wird beim Loslassen.
 */
export function OrderPie({ order, onChange, hoverId, activeId }: OrderPieProps) {
  const { t } = useTranslation();
  const frameRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const shown = drag?.order ?? order;

  // Drei Hervorhebungen mit je eigener Farbe: gezogen, in der Liste berührt, mit Pfeilen bewegt.
  // Sie liegen als Klassen auf den Stücken, damit sie auch beim Umsortieren am Stück bleiben.
  useEffect(() => {
    const frame = frameRef.current;
    if (frame === null) return;
    for (const slice of frame.querySelectorAll<HTMLElement>('[data-id]')) {
      const id = slice.dataset['id'];
      slice.classList.toggle('is-dragged', id === drag?.id);
      slice.classList.toggle('is-hovered', id === hoverId);
      slice.classList.toggle('is-active', id === activeId);
    }
  }, [drag, shown, hoverId, activeId]);

  const items: PieMenuItem[] = shown.map((id) => ({
    id,
    label: t(`desktop.menu.${id}`),
    icon: ACTION_ICONS[id]?.() ?? null,
  }));
  const size = BASE_PIE_SIZE * SCALE;
  const style = { '--pie-scale': SCALE, '--label-scale': 0.8 } as CSSProperties;

  function start(event: PointerEvent<HTMLDivElement>) {
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset['id'];
    if (id === undefined) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ id, order });
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const frame = frameRef.current;
    if (drag === null || frame === null) return;
    const box = frame.getBoundingClientRect();
    const target = sliceIndexAt(
      event.clientX - (box.left + box.width / 2),
      event.clientY - (box.top + box.height / 2),
      drag.order.length,
    );
    const next = moveToIndex(drag.order, drag.id, target);
    if (next !== drag.order) setDrag({ id: drag.id, order: next });
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.releasePointerCapture(event.pointerId);
    if (drag !== null && drag.order !== order) onChange(drag.order);
    setDrag(null);
  }

  return (
    <div
      ref={frameRef}
      className="order-pie"
      style={{ width: size, height: size }}
      title={t('settings.order.dragHint')}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={() => {
        setDrag(null);
      }}
    >
      <div
        className="pie-menu pie-menu--preview"
        data-animation="none"
        data-display="both"
        data-layout="center"
        style={style}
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
    </div>
  );
}
