import { localizePlugin } from './plugin-name.ts';
import { useTranslation } from 'react-i18next';
import { PluginAuthorInfo } from './PluginAuthorInfo.tsx';
import type { PluginManifest } from './plugins-api.ts';

/** Erklärung, Beispielbild und Angaben zum Autor eines Plugins. */
export function PluginDetails({ plugin: original }: { readonly plugin: PluginManifest }) {
  const { t, i18n } = useTranslation();
  const plugin = localizePlugin(original, i18n.language);
  return (
    <>
      {plugin.details && <p className="plugin-details">{plugin.details}</p>}
      {plugin.preview && (
        <img
          className="plugin-preview"
          src={plugin.preview}
          alt={t('settings.plugins.previewAlt', { name: plugin.name })}
        />
      )}
      <PluginAuthorInfo author={plugin.author} />
    </>
  );
}
