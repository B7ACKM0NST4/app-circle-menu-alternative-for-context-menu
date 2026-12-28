import { openUrl } from '@tauri-apps/plugin-opener';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { pluginLink } from './plugin-link.ts';
import type { PluginAuthor } from './plugins-api.ts';

const FIELDS = ['name', 'email', 'discord', 'website', 'github'] as const;

/**
 * Wer das Plugin geschrieben hat. Adressen lassen sich kopieren und, wenn sie unbedenklich
 * aussehen, öffnen; die Angaben selbst prüft niemand.
 */
export function PluginAuthorInfo({
  author,
}: {
  readonly author?: PluginAuthor | null | undefined;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState('');

  async function copy(field: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(field);
  }

  return (
    // Alle Zeilen stehen immer da: So sieht man auch, was das Plugin nicht verrät.
    <dl className="plugin-author">
      {FIELDS.map((field) => {
        const value = author?.[field] ?? '';
        const link = pluginLink(field, value);
        return (
          <div key={field}>
            <dt>{`${t(`settings.plugins.author.${field}`)}: `}</dt>
            <dd>{value}</dd>
            {field !== 'name' && value !== '' && (
              <dd>
                <button
                  type="button"
                  className="btn-small btn-quiet"
                  onClick={() => {
                    void copy(field, value);
                  }}
                >
                  {t(copied === field ? 'settings.plugins.copied' : 'settings.plugins.copy')}
                </button>
              </dd>
            )}
            {link !== null && (
              <dd>
                <button
                  type="button"
                  className="btn-small btn-quiet"
                  title={link}
                  onClick={() => {
                    void openUrl(link);
                  }}
                >
                  {t('settings.plugins.open')}
                </button>
              </dd>
            )}
          </div>
        );
      })}
    </dl>
  );
}
