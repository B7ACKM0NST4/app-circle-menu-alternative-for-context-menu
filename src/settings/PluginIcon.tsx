import { Icon, isIconName } from './Icon.tsx';

/** Symbol eines Plugins: sein Aufgaben-Zeichen mit kleinem Puzzle unten rechts. */
export function PluginIcon({ icon }: { readonly icon?: string | undefined }) {
  return (
    <span className="plugin-mark">
      <Icon name={icon !== undefined && isIconName(icon) ? icon : 'plugin'} />
      <Icon name="plugin" className="plugin-badge" />
    </span>
  );
}
