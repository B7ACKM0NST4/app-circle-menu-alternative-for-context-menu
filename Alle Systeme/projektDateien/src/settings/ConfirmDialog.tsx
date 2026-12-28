import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

interface ConfirmDialogProps {
  // Gibt es etwas zu bestätigen? `null` schließt das Fenster.
  readonly question: { readonly title: string; readonly text: string } | null;
  readonly confirmLabel: string;
  readonly onAnswer: (confirmed: boolean) => void;
}

/** Einfache Rückfrage mit „Ja“ und „Abbrechen“, bevor etwas Unwiderrufliches geschieht. */
export function ConfirmDialog({ question, confirmLabel, onAnswer }: ConfirmDialogProps) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);

  // Das native Dialogelement übernimmt Fokusfalle und Escape-Taste.
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (question !== null && !element.open) element.showModal();
    if (question === null && element.open) element.close();
  }, [question]);

  return (
    <dialog
      ref={dialog}
      className="settings__dialog"
      aria-labelledby="confirm-title"
      onCancel={() => {
        onAnswer(false);
      }}
    >
      {question !== null && (
        <>
          <h2 id="confirm-title">{question.title}</h2>
          <p className="settings__note">{question.text}</p>
          <div className="settings__dialog-buttons">
            <button
              type="button"
              className="btn-small btn-danger"
              onClick={() => {
                onAnswer(true);
              }}
            >
              {confirmLabel}
            </button>
            <button
              type="button"
              className="btn-small btn-quiet"
              onClick={() => {
                onAnswer(false);
              }}
            >
              {t('settings.delete.cancel')}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
