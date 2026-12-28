// Was die Torte zeigt und wie sie aussehen kann.
import type { ReactNode } from 'react';
import type { ScreenPoint } from './pie-geometry.ts';

// Farbe des Außenrings: Grün für „Erzeugen“, sonst die Farbe der App-Kategorie.
export type PieTone = 'create' | 'system' | 'attack' | 'defence' | 'recon';

export interface PieMenuItem {
  readonly id: string;
  readonly label: string;
  readonly icon: ReactNode;
  readonly disabled?: boolean | undefined;
  // Nur das Symbol zeigen; ohne Symbol bleibt der Text, sonst wäre der Button leer.
  readonly hideLabel?: boolean | undefined;
  readonly tone?: PieTone | undefined;
  // Eigene Farbe (#rrggbb, schon geprüft), z. B. für eine Favoriten-Kategorie; sie färbt auch deren Außenring.
  readonly color?: string | undefined;
  // Der Klickpunkt am Bildschirm, z. B. für die Schredder-Animation.
  readonly onSelect?: ((at: ScreenPoint) => void) | undefined;
  // Ein Stück mit Unterpunkten klappt den Außenring auf, z. B. „Erzeugen“ oder eine App-Kategorie.
  readonly children?: readonly PieMenuItem[] | undefined;
}

export type PieDisplay = 'both' | 'icons' | 'text';

export type PieLayout = 'center' | 'inner';

/** Wie die Torte verschwindet, nachdem ein Button gewählt wurde. */
// Wo der Text der Felder steht: als Bogen außerhalb des Kreises, als Bogen im Button am
// äußeren oder am inneren Rand, oder gerade unter dem Symbol.
export type RingText = 'arc' | 'buttonOuter' | 'buttonInner' | 'inside';

/** Wie die Namen in einem Ring stehen und aussehen. */
export interface RingLook {
  readonly ringText: RingText;
  readonly ringTextSize: number;
  readonly ringTextFit: boolean;
  // Eigene Schriftfarbe (#rrggbb); leer: die Farbe des Themes.
  readonly textColor: string;
  readonly textOutline: boolean;
}

export type PieExit = 'none' | 'fade' | 'shrink' | 'spin';

export type PieAnimation =
  'sweep' | 'pop' | 'fade' | 'spin' | 'zoom' | 'drop' | 'bounce' | 'wave' | 'none';
