import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

export type DeleteChoice = 'erase' | 'keep';

interface DeleteDialogProps {
  // Wird gerade etwas gelöscht? Der Name erscheint in der Frage; null schließt das Fenster.
  readonly target: { readonly kind: 'profile' | 'category'; readonly name: string } | null;
  readonly onChoose: (choice: DeleteChoice | null) => void;
}

/** Fragt vor dem Löschen, ob das Profil oder die Kategorie auch vom Computer verschwinden soll. */
export function DeleteDialog({ target, onChoose }: DeleteDialogProps) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);

  // Das native Dialogelement übernimmt Fokusfalle und Escape-Taste.
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (target !== null && !element.open) element.showModal();
    if (target === null && element.open) element.close();
  }, [target]);

  return (
    <dialog
      ref={dialog}
      className="settings__dialog"
      aria-labelledby="delete-title"
      onCancel={() => {
        onChoose(null);
      }}
    >
      {target !== null && (
        <>
          <h2 id="delete-title">{t(`settings.delete.${target.kind}`, { name: target.name })}</h2>
          <p className="settings__note">{t('settings.delete.hint')}</p>
          <div className="settings__dialog-buttons">
            <button
              type="button"
              className="btn-small btn-danger"
              onClick={() => {
                onChoose('erase');
              }}
            >
              {t('settings.delete.erase')}
            </button>
            <button
              type="button"
              className="btn-small btn-warning"
              onClick={() => {
                onChoose('keep');
              }}
            >
              {t('settings.delete.keep')}
            </button>
            <button
              type="button"
              className="btn-small btn-quiet"
              onClick={() => {
                onChoose(null);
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
