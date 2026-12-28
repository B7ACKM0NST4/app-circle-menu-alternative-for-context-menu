import { useTranslation } from 'react-i18next';
import { Icon } from './Icon.tsx';
import type { ResolvedTheme } from './use-ui-theme.ts';

const STARS = Array.from({ length: 28 }, (_, i) => ({
  left: `${String((i * 37) % 100)}%`,
  top: `${String((i * 53) % 70)}%`,
  animationDelay: `${String((i % 7) * 0.2)}s`,
}));

/** Sonnen- oder Mondaufgang über dem Fenster, während die Farben darunter wechseln. */
export function ThemeSky({ theme }: { readonly theme: ResolvedTheme }) {
  const { t } = useTranslation();
  const night = theme === 'dark';
  return (
    <div className={`theme-sky ${night ? 'is-night' : 'is-day'}`} aria-hidden="true">
      {night && STARS.map((star, i) => <span key={i} className="theme-sky__star" style={star} />)}
      {night ? (
        <Icon name="moon" className="theme-sky__orb" />
      ) : (
        <svg className="theme-sky__orb" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10" />
        </svg>
      )}
      <p className="theme-sky__text">{t(`settings.uiTheme.${theme}`)}</p>
    </div>
  );
}
