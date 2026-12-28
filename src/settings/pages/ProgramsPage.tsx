import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isLinux } from '../../platform.ts';
import { ProgramExample } from '../ProgramExample.tsx';
import { Section } from '../Section.tsx';
import { Toggle } from '../Toggle.tsx';
import {
  listKnownPrograms,
  normalizeProgramName,
  SYSTEM_PROGRAMS,
  toggleProgram,
} from '../settings-api.ts';
import type { PageProps } from './page-props.ts';

/** Wo die Torte arbeitet: Windows-Programme und weitere Programme, einzeln auswählbar. */
export function ProgramsPage({ settings, change }: PageProps) {
  const { t } = useTranslation();
  const [known, setKnown] = useState<readonly string[]>([]);

  useEffect(() => {
    void listKnownPrograms().then(setKnown);
  }, []);

  function toggle(exe: string, enabled: boolean) {
    change({ ...settings, enabledPrograms: toggleProgram(settings.enabledPrograms, exe, enabled) });
  }

  return (
    <>
      <Section
        id="always"
        icon="desktop"
        title={t('settings.cards.always.title')}
        hint={t('settings.where.always')}
        first
      >
        <Toggle
          label={t('settings.programs.ownWindow')}
          hint={t('settings.programs.ownWindowHint')}
          checked={settings.menuInSettings}
          onChange={(menuInSettings) => {
            change({ ...settings, menuInSettings });
          }}
        />
        <p role="alert" className="note note--danger">
          {t('settings.gameWarning')}
        </p>
      </Section>
      <Section
        id="system"
        icon={isLinux ? 'desktop' : 'windows'}
        title={t('settings.programs.systemTab')}
        hint={t('settings.cards.system.hint')}
      >
        <div className="expander__block">
          <ProgramExample kind="system" />
        </div>
        <SystemPrograms known={known} enabled={settings.enabledPrograms} onToggle={toggle} />
      </Section>
      <Section
        id="other"
        icon="add"
        title={t('settings.programs.otherTab')}
        hint={t('settings.cards.other.hint')}
      >
        <div className="expander__block">
          <ProgramExample kind="other" />
          <OtherPrograms known={known} enabled={settings.enabledPrograms} onToggle={toggle} />
        </div>
      </Section>
    </>
  );
}

interface ListProps {
  readonly known: readonly string[];
  readonly enabled: readonly string[];
  readonly onToggle: (exe: string, enabled: boolean) => void;
}

function SystemPrograms({ known, enabled, onToggle }: ListProps) {
  const { t } = useTranslation();
  // Linux bringt je nach Oberfläche andere Programme mit, darum erscheinen nur die vorhandenen.
  const shown = SYSTEM_PROGRAMS.filter(
    ({ exe }) => !isLinux || known.includes(exe) || enabled.includes(exe),
  );
  return (
    <ul className="row-list">
      {shown.map(({ exe, key }) => (
        <li key={exe}>
          <Toggle
            label={t(`settings.programs.system.${key}`)}
            hint={exe}
            checked={enabled.includes(exe)}
            onChange={(on) => {
              onToggle(exe, on);
            }}
          />
        </li>
      ))}
    </ul>
  );
}

function OtherPrograms({ known, enabled, onToggle }: ListProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');

  const systemExes = useMemo(() => SYSTEM_PROGRAMS.map((program) => program.exe), []);
  // Bereits ausgewählte Programme bleiben sichtbar, auch wenn Windows sie gerade nicht auflistet.
  const all = useMemo(() => {
    const names = new Set([...known, ...enabled]);
    return [...names].filter((name) => !systemExes.includes(name)).sort();
  }, [known, enabled, systemExes]);

  const query = search.trim().toLowerCase();
  const shown = all.filter((name) => name.includes(query));
  const typed = normalizeProgramName(search);
  const canAddTyped = typed !== '' && !all.includes(typed) && !systemExes.includes(typed);

  return (
    <>
      <input
        type="search"
        className="settings__search"
        value={search}
        placeholder={t('settings.programs.search')}
        aria-label={t('settings.programs.search')}
        onChange={(event) => {
          setSearch(event.target.value);
        }}
      />
      <ul className="settings__checklist settings__checklist--scroll">
        {shown.map((name) => (
          <li key={name}>
            <label className="settings__option">
              <input
                type="checkbox"
                checked={enabled.includes(name)}
                onChange={(event) => {
                  onToggle(name, event.target.checked);
                }}
              />
              {name}
            </label>
          </li>
        ))}
      </ul>
      {canAddTyped && (
        <button
          type="button"
          onClick={() => {
            onToggle(typed, true);
            setSearch('');
          }}
        >
          {t('settings.programs.addTyped', { name: typed })}
        </button>
      )}
      <p className="settings__note">{t('settings.programs.hint')}</p>
    </>
  );
}
