import type { PluginManifest } from './plugins-api.ts';

/** `name` gilt auf Deutsch; in jeder anderen Sprache zählt der englische Name, falls es einen gibt. */
export function pluginName({ name, names }: PluginManifest, language: string): string {
  return language.startsWith('de') ? name : (names?.['en'] ?? name);
}

/** Das Plugin mit Name, Texten und Bild in der Sprache der Oberfläche; ohne Übersetzung bleibt Deutsch. */
export function localizePlugin(plugin: PluginManifest, language: string): PluginManifest {
  if (language.startsWith('de')) return plugin;
  return {
    ...plugin,
    name: pluginName(plugin, language),
    description: plugin.descriptions?.['en'] ?? plugin.description,
    details: plugin.detailTexts?.['en'] ?? plugin.details ?? '',
    preview: plugin.previewEn ?? plugin.preview ?? null,
  };
}
