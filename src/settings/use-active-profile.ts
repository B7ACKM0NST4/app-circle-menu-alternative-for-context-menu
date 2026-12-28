import { useEffect, useState } from 'react';
import { effectiveProfile, profileStore, type Settings } from './settings-api.ts';

/** Name des Profils, das in der benutzten Kategorie gilt. Leer, solange es keines gibt. */
export function useActiveProfile(settings: Settings | null): string {
  const [name, setName] = useState('');

  useEffect(() => {
    if (settings === null) return;
    void profileStore(settings.profilesDir)
      .then((store) => {
        const category = store.categories.find((entry) => entry.name === store.active);
        setName(category === undefined ? '' : (effectiveProfile(category)?.name ?? ''));
      })
      // Die Meldung dazu steht auf der Seite „Profile“.
      .catch(() => {
        setName('');
      });
  }, [settings]);

  return name;
}
