import { getVersion } from '@tauri-apps/api/app';
import { openUrl } from '@tauri-apps/plugin-opener';
import { useEffect, useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { AppLogo } from '../../AppLogo.tsx';
import brandLogo from '../../assets/brand-logo.png';
import {
  ABOUT_AUTHOR,
  ABOUT_DISCORD,
  ABOUT_GITHUB_PROFILE,
  ABOUT_GITHUB_PROJECT,
  ABOUT_WEBSITE,
} from '../about-info.ts';
import { Icon, type IconName } from '../Icon.tsx';
import { Section } from '../Section.tsx';
import { DevTools } from './DevTools.tsx';
import type { PageProps } from './page-props.ts';

/** Ein Link, der im Standardbrowser öffnet statt im Einstellungsfenster. */
function ExternalLink({ href, className }: { href: string; className?: string }) {
  function open(event: MouseEvent) {
    event.preventDefault();
    void openUrl(href);
  }
  return (
    <a className={className} href={href} onClick={open}>
      {href.replace('https://', '')}
    </a>
  );
}

function AuthorRow({ icon, label, href }: { icon: IconName; label: string; href: string }) {
  return (
    <div>
      <Icon name={icon} />
      <dt>{label}</dt>
      <dd>{href !== '' && <ExternalLink href={href} />}</dd>
    </div>
  );
}

function Author() {
  const { t } = useTranslation();
  return (
    <>
      <div className="author-brand">
        <img src={brandLogo} alt={t('about.logo', { name: ABOUT_AUTHOR })} width="96" height="96" />
        <div>
          <p className="author-brand__name">{ABOUT_AUTHOR}</p>
          <p className="row-hint">
            {t('about.developer')}
          </p>
        </div>
      </div>
      <div className="author-ask">
        <Icon name="chat" />
        <p>
          <strong>{t('about.ask')}</strong>
          <br />
          {t('about.askDiscord')}
        </p>
        <button
          type="button"
          className="btn-small btn-solid"
          onClick={() => {
            void openUrl(ABOUT_DISCORD);
          }}
        >
          {t('about.toDiscord')}
        </button>
      </div>
      <dl className="author-list">
        <AuthorRow icon="code" label="GitHub" href={ABOUT_GITHUB_PROFILE} />
        <AuthorRow icon="chat" label="Discord" href={ABOUT_DISCORD} />
        <AuthorRow icon="globe" label={t('about.website')} href={ABOUT_WEBSITE} />
      </dl>
    </>
  );
}

/** Info: Autor und Angaben zum Programm; steht ganz am Ende der Einstellungen. */
export function AboutPage({ settings, change }: PageProps) {
  const { t } = useTranslation();
  const [version, setVersion] = useState('');

  useEffect(() => {
    void getVersion().then(setVersion);
  }, []);

  return (
    <>
      <Section id="author" icon="person" title={t('settings.cards.author.title')} first>
        <Author />
      </Section>
      <Section id="info" icon="pie" title={t('settings.cards.info.title')}>
        <div className="about">
          <AppLogo />
          <div>
            <p className="about__name">
              {t('appName')}{' '}
              <span className="row-hint">{version}</span>
            </p>
            <p className="row-hint">{t('about.intro')}</p>
            <p className="row-hint">{t('about.safe')}</p>
            {ABOUT_GITHUB_PROJECT !== '' && <ExternalLink href={ABOUT_GITHUB_PROJECT} />}
          </div>
        </div>
      </Section>
      <Section id="dev" icon="code" title={t('about.tabs.dev')}>
        <div className="expander__block">
          <DevTools settings={settings} change={change} />
        </div>
      </Section>
    </>
  );
}
