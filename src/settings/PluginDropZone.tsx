import { getCurrentWebview } from '@tauri-apps/api/webview';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface Props {
  readonly onFiles: (files: readonly string[]) => void;
  readonly children: ReactNode;
}

/**
 * Fläche, auf die man eine Plugin-ZIP zieht. Dateien nimmt Tauri selbst entgegen und nennt nur die
 * Mausstelle im Fenster; ob sie über der Fläche liegt, wird darum hier geprüft.
 */
export function PluginDropZone({ onFiles, children }: Props) {
  const { t } = useTranslation();
  const zone = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  // Der Empfänger wird nur einmal angemeldet, soll aber immer die neueste Funktion rufen.
  const receive = useRef(onFiles);
  useEffect(() => {
    receive.current = onFiles;
  }, [onFiles]);

  useEffect(() => {
    // Die Stelle kommt in Bildschirmpixeln, die Fläche misst in Seitenpixeln.
    function isOverZone({ x, y }: { x: number; y: number }) {
      const box = zone.current?.getBoundingClientRect();
      if (box === undefined) return false;
      const left = x / window.devicePixelRatio;
      const top = y / window.devicePixelRatio;
      return left >= box.left && left <= box.right && top >= box.top && top <= box.bottom;
    }
    const listening = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === 'leave') {
        setHovered(false);
        return;
      }
      const over = isOverZone(payload.position);
      setHovered(over && payload.type !== 'drop');
      if (over && payload.type === 'drop') receive.current(payload.paths);
    });
    return () => {
      void listening.then((stop) => {
        stop();
      });
    };
  }, []);

  return (
    <div ref={zone} className="plugin-drop" data-hovered={hovered}>
      <p>{t('settings.plugins.drop')}</p>
      {children}
    </div>
  );
}
