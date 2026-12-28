import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { desktopIconSize } from './settings-api.ts';

// Solide Symbole (gefüllte Flächen), nach dem Vorbild der Windows-Desktopsymbole.
function FolderGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <path
        fill="currentColor"
        d="M3 6a2 2 0 0 1 2-2h4.2l2 2H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"
      />
    </svg>
  );
}

function DocumentGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <path fill="currentColor" d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" />
      <path fill="var(--color-window)" d="M7 12h10v1.6H7zm0 3.6h10v1.6H7zM7 8.4h5v1.6H7z" />
    </svg>
  );
}

/**
 * Ein Ordner und ein Textdokument in der Größe, die Windows auf dem Desktop zeigt. Sie stehen am
 * linken Rand der Vorschau, damit man die Größe der MenüTorte danach einschätzen kann.
 */
export function DesktopSamples() {
  const { t } = useTranslation();
  const [size, setSize] = useState(48);

  useEffect(() => {
    void desktopIconSize().then(setSize);
  }, []);

  return (
    <ul className="desktop-samples" aria-label={t('settings.size.samples')}>
      <li>
        <span className="desktop-samples__icon" style={{ width: size, height: size }}>
          <FolderGlyph />
        </span>
        {t('settings.size.sampleFolder')}
      </li>
      <li>
        <span className="desktop-samples__icon" style={{ width: size, height: size }}>
          <DocumentGlyph />
        </span>
        {t('settings.size.sampleDocument')}
      </li>
    </ul>
  );
}
