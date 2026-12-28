import { useTranslation } from 'react-i18next';
import { AppLogo } from '../AppLogo.tsx';
import { systemLanguage } from '../use-language.ts';

/** So sieht die Verknüpfung auf dem Desktop aus. Ihr Name richtet sich nach Windows. */
export function ShortcutPreview() {
  const { t, i18n } = useTranslation();
  const name = i18n.getFixedT(systemLanguage())('appName');
  return (
    <div className="row">
      <div className="shortcut-desk" aria-hidden="true">
        <span className="shortcut-desk__icon">
          <AppLogo />
          <svg className="shortcut-desk__arrow" viewBox="0 0 16 16">
            <rect width="16" height="16" rx="2" fill="#fff" />
            <path
              d="M4 12V8.5C4 6.6 5.6 5 7.5 5H9V3l4 3.5L9 10V8H7.5C6.7 8 6 8.7 6 9.5V12z"
              fill="#0a7fb8"
            />
          </svg>
        </span>
        <span className="shortcut-desk__name">{name}</span>
      </div>
      <span className="row-text">
        <span className="row-label">{t('shortcut.previewTitle')}</span>
        <span className="row-hint">{t('shortcut.previewHint')}</span>
      </span>
    </div>
  );
}
