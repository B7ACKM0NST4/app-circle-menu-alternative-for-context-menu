import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';

// Erst ab dieser Strecke gilt eine Mausbewegung als Ziehen; kürzere Bewegungen bleiben ein Klick.
const DRAG_THRESHOLD_PX = 5;

export interface DragGhost {
  readonly label: string;
  readonly x: number;
  readonly y: number;
}

interface Pending<T> {
  readonly payload: T;
  readonly label: string;
  readonly startX: number;
  readonly startY: number;
}

/** Das Ablageziel unter dem Zeiger: das nächste Element mit `data-drop`, dessen Wert zurückkommt. */
function dropTargetAt(x: number, y: number): string | null {
  const element = document.elementFromPoint(x, y);
  return element?.closest<HTMLElement>('[data-drop]')?.dataset['drop'] ?? null;
}

/**
 * Ziehen und Ablegen mit dem Zeiger. Das eingebaute Ziehen des Browsers geht im Tauri-Fenster nicht
 * zuverlässig, weil Tauri Dateien-Ablegen selbst abfängt; darum wird es hier nachgebaut.
 */
export function usePointerDrag<T>(onDrop: (payload: T, target: string) => void) {
  const [ghost, setGhost] = useState<DragGhost | null>(null);
  const [overTarget, setOverTarget] = useState<string | null>(null);
  const pending = useRef<Pending<T> | null>(null);
  const dragging = useRef(false);
  const stopListening = useRef<(() => void) | null>(null);
  const drop = useRef(onDrop);

  useEffect(() => {
    drop.current = onDrop;
  }, [onDrop]);

  // Beim Schließen der Seite mitten im Ziehen dürfen keine Zuhörer übrig bleiben.
  useEffect(
    () => () => {
      stopListening.current?.();
    },
    [],
  );

  const start = useCallback((event: PointerEvent<HTMLElement>, payload: T, label: string) => {
    // Knöpfe im gezogenen Eintrag, etwa „Entfernen“, bleiben normale Knöpfe.
    if (event.button !== 0 || (event.target as HTMLElement).closest('button, select') !== null)
      return;
    pending.current = { payload, label, startX: event.clientX, startY: event.clientY };

    const move = (moved: globalThis.PointerEvent) => {
      const current = pending.current;
      if (current === null) return;
      const far =
        Math.hypot(moved.clientX - current.startX, moved.clientY - current.startY) >
        DRAG_THRESHOLD_PX;
      if (!dragging.current && !far) return;
      dragging.current = true;
      setGhost({ label: current.label, x: moved.clientX, y: moved.clientY });
      setOverTarget(dropTargetAt(moved.clientX, moved.clientY));
    };
    const finish = (released: globalThis.PointerEvent) => {
      const current = pending.current;
      if (current !== null && dragging.current && released.type === 'pointerup') {
        const target = dropTargetAt(released.clientX, released.clientY);
        if (target !== null) drop.current(current.payload, target);
      }
      pending.current = null;
      dragging.current = false;
      setGhost(null);
      setOverTarget(null);
      stopListening.current?.();
      stopListening.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    stopListening.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
  }, []);

  return { ghost, overTarget, start };
}
