// Gefüllte Symbole für die Windows-Aktionen. Sie folgen den bekannten Bildern aus Windows und den
// meisten Programmen: zwei Blätter für Kopieren, Schere für Ausschneiden, Klemmbrett für Einfügen.
import type { ReactNode } from 'react';

interface IconProps {
  readonly className?: string | undefined;
}

function Solid({ className, children }: IconProps & { readonly children: ReactNode }) {
  return (
    <svg
      className={className ?? 'pie-menu__icon'}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path d="M8 5a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-1v-2h1a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v1H8z" />
      <path d="M4 9a3 3 0 0 1 3-3h5a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" />
    </Solid>
  );
}

export function CutIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <rect x="10.9" y="3" width="2.2" height="18" rx="1.1" transform="rotate(35 12 12)" />
      <rect x="10.9" y="3" width="2.2" height="18" rx="1.1" transform="rotate(-35 12 12)" />
      <path
        fillRule="evenodd"
        d="M6 15.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm0 1.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zM18 15.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm0 1.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"
      />
    </Solid>
  );
}

export function PasteIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path
        fillRule="evenodd"
        d="M9 2h6a1 1 0 0 1 1 1v1h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V3a1 1 0 0 1 1-1zm1 2v2h4V4zm-2 7v2h8v-2zm0 4v2h8v-2z"
      />
    </Solid>
  );
}

export function RenameIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <g transform="rotate(45 12 12)">
        <rect x="10" y="1.5" width="4" height="3" rx="1" />
        <rect x="10" y="5.5" width="4" height="10" />
        <polygon points="10,16.5 14,16.5 12,21.5" />
      </g>
    </Solid>
  );
}

export function DeleteIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path
        fillRule="evenodd"
        d="M9 3h6l1 1h4v2H4V4h4zM5 8h14l-1 12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2zm4 3v8h1.5v-8zm4.5 0v8H15v-8z"
      />
    </Solid>
  );
}

export function OpenIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path d="M2 6a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v1H8a2 2 0 0 0-1.9 1.4L2 18z" />
      <path d="M3.4 20a1 1 0 0 1-1-1.3l3.2-8.5A2 2 0 0 1 7.5 9H22a1 1 0 0 1 1 1.3l-2.7 8.7a2 2 0 0 1-1.9 1H3.4z" />
    </Solid>
  );
}

export function NewIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path d="M10.5 3h3v7.5H21v3h-7.5V21h-3v-7.5H3v-3h7.5z" />
    </Solid>
  );
}

// Ein Blatt mit umgeknickter Ecke und drei Textzeilen.
export function NewTextIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path
        fillRule="evenodd"
        d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm7 1.5V9h5.5zM7 12h10v1.8H7zm0 3.5h10v1.8H7z"
      />
    </Solid>
  );
}

export function NewFolderIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path
        fillRule="evenodd"
        d="M2 6a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zm9 4v2.5H8.5v2H11V17h2v-2.5h2.5v-2H13V10z"
      />
    </Solid>
  );
}

export function UndoIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path d="M12.5 8c-2.65 0-5.05 1-6.9 2.6L2 7v9h9l-3.6-3.6A8 8 0 0 1 12.5 10c3.5 0 6.5 2.3 7.6 5.5l2.4-.8C21.1 10.7 17.2 8 12.5 8z" />
    </Solid>
  );
}

export function RedoIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path d="M18.4 10.6C16.55 8.99 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z" />
    </Solid>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path d="M17.65 6.35A8 8 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4z" />
    </Solid>
  );
}

export function PropertiesIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path
        fillRule="evenodd"
        d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1 5h2v2h-2zm0 4h2v6h-2z"
      />
    </Solid>
  );
}

const GEAR_ANGLES = [0, 45, 90, 135] as const;

export function SettingsIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path
        fillRule="evenodd"
        d="M12 5.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zm0 3.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"
      />
      {GEAR_ANGLES.map((angle) => (
        <g key={angle} transform={`rotate(${String(angle)} 12 12)`}>
          <rect x="10" y="2" width="4" height="4.5" rx="1" />
          <rect x="10" y="17.5" width="4" height="4.5" rx="1" />
        </g>
      ))}
    </Solid>
  );
}

// Kachel-Raster in der Mitte der Torte: öffnet die Favoriten-Programme.
export function AppsGridIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <rect x="13" y="3" width="8" height="8" rx="2" />
      <rect x="3" y="13" width="8" height="8" rx="2" />
      <rect x="13" y="13" width="8" height="8" rx="2" />
    </Solid>
  );
}

export function BackIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path d="M10 4 2 12l8 8v-5h5a5 5 0 0 1 5 5v-3a7 7 0 0 0-7-7h-3z" />
    </Solid>
  );
}

// Ein Programmfenster mit Titelleiste, für Favoriten ohne eigenes Symbol.
export function AppWindowIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path
        fillRule="evenodd"
        d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm-0 5v9h14V9z"
      />
    </Solid>
  );
}

export function CategoryFolderIcon(props: IconProps) {
  return (
    <Solid {...props}>
      <path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </Solid>
  );
}

// „Mehr …“ hat bewusst kein Symbol: Der Text enthält die drei Punkte schon.

/** Symbol je Aktion; die Kennungen stehen in `PieAction` (build-items.ts). */
export const ACTION_ICONS: Readonly<Record<string, () => ReactNode>> = {
  open: () => <OpenIcon />,
  new: () => <NewIcon />,
  newFolder: () => <NewFolderIcon />,
  newText: () => <NewTextIcon />,
  copy: () => <CopyIcon />,
  cut: () => <CutIcon />,
  paste: () => <PasteIcon />,
  rename: () => <RenameIcon />,
  delete: () => <DeleteIcon />,
  undo: () => <UndoIcon />,
  redo: () => <RedoIcon />,
  refresh: () => <RefreshIcon />,
  properties: () => <PropertiesIcon />,
  settings: () => <SettingsIcon />,
};
