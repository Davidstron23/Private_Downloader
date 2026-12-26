import { useEffect, useId, useRef, MouseEvent, SyntheticEvent } from 'react';
import { TrashIcon as Trash } from '@phosphor-icons/react/dist/csr/Trash';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancelar',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const messageId = useId();

  // El estado `open` manda: abre y cierra el <dialog> nativo (foco atrapado, Esc, fondo inerte)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Foco inicial en Cancelar: es lo más seguro en una acción destructiva
      cancelRef.current?.focus();
    } else if (!open && dialog.open) dialog.close();
  }, [open]);

  // Esc: se evita el cierre nativo y se deja que el padre decida a través de `open`
  const handleCancel = (e: SyntheticEvent<HTMLDialogElement>): void => {
    e.preventDefault();
    onCancel();
  };

  // Clic en el fondo (el propio <dialog>, no su contenido) cuenta como cancelar
  // Solo si el botón se pulsó y se soltó en el fondo: arrastrar texto desde dentro no cancela
  const downOnBackdrop = useRef(false);
  const handleMouseDown = (e: MouseEvent<HTMLDialogElement>): void => {
    downOnBackdrop.current = e.target === dialogRef.current;
  };
  const handleClick = (e: MouseEvent<HTMLDialogElement>): void => {
    const fromBackdrop = downOnBackdrop.current;
    downOnBackdrop.current = false;
    if (fromBackdrop && e.target === dialogRef.current) onCancel();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={messageId}
      onCancel={handleCancel}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      className="lib-dlg"
    >
      <div className="lib-dlg-body">
        <span className="lib-dlg-tile" data-danger={danger} aria-hidden="true">
          <Trash size={22} weight="duotone" />
        </span>
        <h2 id={titleId} className="lib-dlg-title">
          {title}
        </h2>
        <p id={messageId} className="lib-dlg-msg">
          {message}
        </p>
        <div className="lib-dlg-actions">
          <button
            type="button"
            ref={cancelRef}
            onClick={onCancel}
            className="lib-dlg-btn lib-dlg-cancel"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            data-danger={danger}
            className="lib-dlg-btn lib-dlg-confirm"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
