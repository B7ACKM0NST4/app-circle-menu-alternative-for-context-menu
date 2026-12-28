import type { Settings } from '../settings-api.ts';

export interface PageProps {
  readonly settings: Settings;
  readonly change: (next: Settings) => void;
}
