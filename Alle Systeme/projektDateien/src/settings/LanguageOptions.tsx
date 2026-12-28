import { useTranslation } from 'react-i18next';
import { Icon } from './Icon.tsx';
import type { PageProps } from './pages/page-props.ts';
import type { Settings } from './settings-api.ts';

const LANGUAGES: readonly Settings['language'][] = ['auto', 'de', 'en'];

/** Sprache des Fensters und des Circle Menus als Auswahlkarten. */
export function LanguageOptions({ settings, change }: PageProps) {
  const { t } = useTranslation();
  return (
    <>
      <fieldset className="choice-cards">
        <legend className="visually-hidden">{t('settings.language.title')}</legend>
        {LANGUAGES.map((language) => (
          <label key={language} className="choice-card">
            <input
              type="radio"
              name="language"
              checked={settings.language === language}
              onChange={() => {
                change({ ...settings, language });
              }}
            />
            <span className="choice-card__visual">
              {language === 'auto' ? (
                <Icon name="desktop" />
              ) : (
                <span className="lang-badge">{language.toUpperCase()}</span>
              )}
            </span>
            <span className="row-text">
              <span className="row-label">{t(`settings.language.${language}.title`)}</span>
              <span className="row-hint">{t(`settings.language.${language}.note`)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="note note--info">{t('settings.language.more')}</p>
    </>
  );
}
