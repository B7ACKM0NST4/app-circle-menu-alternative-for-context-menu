// Gefüllte Icons für das Tortenmenü (Icons sind immer solid).
import { useId, type ReactNode } from 'react';
import './CloneTankIcon.css';

interface IconProps {
  readonly className?: string | undefined;
}

function Svg({ className, d }: IconProps & { readonly d: string }) {
  return (
    <svg
      className={className ?? 'pie-menu__icon'}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path fillRule="evenodd" d={d} />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Svg
      {...props}
      d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z"
    />
  );
}

// Gefüllte Balken: die Mitte führt zurück zu den Funktionen.
export function FunctionsIcon(props: IconProps) {
  return <Svg {...props} d="M3 4h18v4H3zm0 6h18v4H3zm0 6h18v4H3z" />;
}

function SolidSvg({ className, children }: IconProps & { readonly children: ReactNode }) {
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

// Transport: Teleporter mit Energiestrahl.
export function TeleportIcon(props: IconProps) {
  return (
    <SolidSvg {...props}>
      <polygon points="12,1.5 17.3,4.2 12,6.9 6.7,4.2" />
      <polygon points="6.3,5 11.4,7.6 11.4,12.8 6.3,10.2" />
      <polygon points="12.6,7.6 17.7,5 17.7,10.2 12.6,12.8" />
      <rect x="6.5" y="14.2" width="3.5" height="1.3" rx="0.6" />
      <rect x="11" y="14.2" width="2" height="1.3" rx="0.6" />
      <rect x="14" y="14.2" width="3.5" height="1.3" rx="0.6" />
      <rect x="8" y="16.6" width="2" height="1.3" rx="0.6" />
      <rect x="12.5" y="16.6" width="3" height="1.3" rx="0.6" />
      <ellipse cx="12" cy="21" rx="8.5" ry="2.2" />
    </SolidSvg>
  );
}

// Klonen: Klontank. Die Maske braucht eine eindeutige ID, weil das Icon mehrfach im DOM stehen kann.
// Farben und Animation „Doppelgänger“ stehen in CloneTankIcon.css; die Geister-Figur ist anfangs
// unsichtbar und gleitet beim Überfahren seitlich heraus.
export function CloneTankIcon({ className }: IconProps) {
  const maskId = useId();
  return (
    <svg
      className={`${className ?? 'pie-menu__icon'} clone-icon`}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <mask id={maskId}>
        <rect width="24" height="24" fill="#fff" />
        <rect x="7" y="5.5" width="10" height="13" rx="1" fill="#000" />
      </mask>
      <rect className="clone-icon__cap" x="4" y="1" width="16" height="3" rx="1" />
      <rect
        className="clone-icon__wall"
        x="5"
        y="3.5"
        width="14"
        height="17"
        mask={`url(#${maskId})`}
      />
      <rect className="clone-icon__cap" x="4" y="20" width="16" height="3" rx="1" />
      <g className="clone-icon__ghost">
        <circle cx="12" cy="9" r="2" />
        <path d="M8.8 18.5v-2.5a3.2 3.2 0 0 1 6.4 0v2.5z" />
      </g>
      <g className="clone-icon__figure">
        <circle cx="12" cy="9" r="2" />
        <path d="M8.8 18.5v-2.5a3.2 3.2 0 0 1 6.4 0v2.5z" />
      </g>
      <circle className="clone-icon__bubble" cx="8.6" cy="12.5" r="0.8" />
      <circle className="clone-icon__bubble" cx="15.6" cy="7.4" r="0.6" />
      <circle className="clone-icon__bubble" cx="15.4" cy="11" r="0.9" />
    </svg>
  );
}

// Hier ablegen: Kiste am Fallschirm.
export function ParachuteIcon(props: IconProps) {
  return (
    <SolidSvg {...props}>
      <path d="M3 9.5A9 7.5 0 0 1 21 9.5Q18.8 7.8 16.5 9.5Q14.2 7.8 12 9.5Q9.8 7.8 7.5 9.5Q5.2 7.8 3 9.5z" />
      <polygon points="3.4,9.6 4.6,9.6 9.6,16 8.4,16" />
      <polygon points="20.6,9.6 19.4,9.6 14.4,16 15.6,16" />
      <rect x="11.4" y="9.5" width="1.2" height="6.5" />
      <rect x="8" y="16" width="8" height="6.5" rx="1" />
    </SolidSvg>
  );
}

// Neu erzeugen: Keimling auf einem Erdhügel.
export function SproutIcon(props: IconProps) {
  return (
    <SolidSvg {...props}>
      <rect x="11.2" y="10" width="1.6" height="9" />
      <path d="M11.5 14C6 14.6 3 10.5 3.5 5.5 9 5.5 12 9 11.5 14z" />
      <path d="M12.5 11.5C12.5 6.5 15.5 3 21 3c0 5.2-3 8.5-8.5 8.5z" />
      <path d="M3 23v-1.5a9 3.5 0 0 1 18 0V23z" />
    </SolidSvg>
  );
}

// Bezeichnen: Hängeetikett an einer Schnur. Die Schnur ist das einzige Linienstück, weil ein
// gefüllter Faden in 20 px zum Klecks würde.
export function LabelTagIcon(props: IconProps) {
  return (
    <SolidSvg {...props}>
      <g transform="rotate(-20 12 12)">
        <path
          fillRule="evenodd"
          d="M8 7l4-4 4 4v13.5a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1zM12 5.9a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 1 0 0-2.2zM10 11h4v1.3h-4zm0 2.6h4v1.3h-4zm0 2.6h2.6v1.3H10z"
        />
      </g>
      <path
        d="M10.3 7.3c-2-1-2.5-3.5-5-4.5-1.2-.5-2.5 0-3 1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </SolidSvg>
  );
}

// Abrufen: aufgeklappte Datenkiste, aus der Licht strahlt.
export function OpenBoxIcon(props: IconProps) {
  return (
    <SolidSvg {...props}>
      <rect x="11.3" y="1.5" width="1.4" height="5" rx="0.6" />
      <polygon points="7.6,3.6 8.8,3 10.6,6.8 9.4,7.4" />
      <polygon points="16.4,3.6 15.2,3 13.4,6.8 14.6,7.4" />
      <polygon points="4,11 1.2,7.6 6.8,7.6 9.6,11" />
      <polygon points="20,11 22.8,7.6 17.2,7.6 14.4,11" />
      <path fillRule="evenodd" d="M4 11.6h16V21a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM9 15v1.4h6V15z" />
    </SolidSvg>
  );
}
