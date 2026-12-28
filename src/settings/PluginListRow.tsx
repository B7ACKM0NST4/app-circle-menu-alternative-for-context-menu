import { useTranslation } from 'react-i18next';
import { Icon } from './Icon.tsx';
import { PluginIcon } from './PluginIcon.tsx';
import { localizePlugin } from './plugin-name.ts';
import { PluginDetails } from './PluginDetails.tsx';
import type { PluginManifest } from './plugins-api.ts';

interface PluginListRowProps {
  readonly plugin: PluginManifest;
  readonly infoShown: boolean;
  readonly onOpen: () => void;
  readonly onInfo: () => void;
  readonly onRemove: () => void;
}

/** Ein installiertes Plugin in der Liste. */
export function PluginListRow({ plugin, infoShown, onOpen, onInfo, onRemove }: PluginListRowProps) {
  const { t, i18n } = useTranslation();
  const hasPage = plugin.permissions.includes('settingsPage');
  const shown = localizePlugin(plugin, i18n.language);

  return (
    <li className="row plugin-row">
      <span className="plugin-tile">
        <PluginIcon icon={plugin.icon} />
      </span>
      <span className="row-text">
        <span className="row-label">
          {shown.name} <small>{plugin.version}</small>
        </span>
        <span className="row-hint">{shown.description}</span>
      </span>
      <span className="settings__profile-buttons">
        {hasPage && (
          <button type="button" className="btn-small btn-solid" onClick={onOpen}>
            <Icon name="gear" />
            {t('settings.plugins.pageButton')}
          </button>
        )}
        <button
          type="button"
          className="btn-small"
          aria-expanded={infoShown}
          aria-label={t('settings.plugins.info')}
          title={t('settings.plugins.info')}
          onClick={onInfo}
        >
          <Icon name="info" />
        </button>
        <button
          type="button"
          className="btn-small btn-danger"
          aria-label={t('settings.plugins.remove')}
          title={t('settings.plugins.remove')}
          onClick={onRemove}
        >
          <Icon name="trash" />
        </button>
      </span>
      {infoShown && (
        <div className="plugin-row__details">
          <PluginDetails plugin={plugin} />
        </div>
      )}
    </li>
  );
}
