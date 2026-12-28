import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { pluginCode, type PluginManifest } from '../settings/plugins-api.ts';
import { answerPlugin } from './plugin-bridge.ts';
import { pluginHost } from './plugin-host.ts';
import { pluginDocument } from './plugin-document.ts';

// Der Rahmen wächst mit seinem Inhalt, aber nicht ohne Grenze.
const clampHeight = (height: number) => Math.min(4000, Math.max(200, Math.ceil(height)));

interface Props {
  readonly plugin: PluginManifest;
  readonly theme: 'light' | 'dark' | undefined;
  readonly animated: boolean;
  readonly multiple: boolean;
}

/** Zeigt die Seite eines Plugins abgeschottet an und beantwortet seine Fragen. */
export function PluginFrame({ plugin, theme, animated, multiple }: Props) {
  const { t, i18n } = useTranslation();
  const frame = useRef<HTMLIFrameElement>(null);
  const loads = useRef(0);
  const [page, setPage] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    void pluginCode(plugin.id).then((code) => {
      setPage(pluginDocument(code));
    });
  }, [plugin.id]);

  useEffect(() => {
    const host = pluginHost(plugin.id, i18n.language, (height) => {
      if (frame.current) frame.current.style.height = `${String(clampHeight(height))}px`;
    });
    function onMessage(event: MessageEvent) {
      const source = frame.current?.contentWindow;
      // Nur der eigene Rahmen darf fragen.
      if (!source || event.source !== source) return;
      void answerPlugin(event.data, plugin.permissions, host).then((reply) => {
        if (reply !== null) source.postMessage(reply, '*');
      });
    }
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
    };
  }, [plugin, i18n.language]);

  const sendTheme = useCallback(() => {
    frame.current?.contentWindow?.postMessage({ mtTheme: theme, animated, multiple }, '*');
  }, [theme, animated, multiple]);
  useEffect(sendTheme, [sendTheme]);

  if (blocked) {
    return (
      <p role="alert" className="settings__error">
        {t('settings.plugins.blocked')}
      </p>
    );
  }
  if (page === null) return null;
  return (
    <iframe
      ref={frame}
      className="plugin-frame"
      title={plugin.name}
      // Ohne „allow-same-origin“ hat der Rahmen keinen Ursprung und kommt nicht ans Programm.
      sandbox="allow-scripts allow-forms"
      srcDoc={page}
      onLoad={() => {
        // Lädt der Rahmen ein zweites Mal, hat das Plugin ihn woandershin geschickt.
        loads.current += 1;
        if (loads.current > 1) setBlocked(true);
        else sendTheme();
      }}
    />
  );
}
