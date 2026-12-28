import { AppWindowIcon, CategoryFolderIcon } from '../pie-menu/action-icons.tsx';
import type { PieMenuItem } from '../pie-menu/PieMenu.tsx';
import type { MenuModel, ModelItem } from './menu-model.ts';

// Nur ein PNG als Base64-Adresse wird gezeigt, alles andere nie.
export function appIcon(source: string | undefined) {
  if (source === undefined || !source.startsWith('data:image/png;base64,')) {
    return <AppWindowIcon />;
  }
  return <img className="pie-menu__icon pie-menu__icon--app" src={source} alt="" />;
}

/** Macht aus den geprüften Daten eines Plugins die Button der Torte. */
export function modelToPie(
  model: MenuModel,
  launch: (path: string) => void,
  icons: Readonly<Record<string, string>>,
): { apps: readonly PieMenuItem[]; root: readonly PieMenuItem[] | undefined } {
  function toItem(item: ModelItem): PieMenuItem {
    const { path, children } = item;
    if (path === undefined) {
      return {
        id: item.id,
        label: item.label,
        icon: <CategoryFolderIcon />,
        color: item.color,
        disabled: (children?.length ?? 0) === 0,
        children: (children ?? []).map(toItem),
      };
    }
    return {
      id: item.id,
      label: item.label,
      icon: appIcon(model.icons ? icons[path] : undefined),
      hideLabel: item.hideLabel,
      onSelect: () => {
        launch(path);
      },
    };
  }
  return { apps: model.apps.map(toItem), root: model.root?.map(toItem) };
}
