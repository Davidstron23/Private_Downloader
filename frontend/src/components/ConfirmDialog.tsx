import { useEffect, useId, useRef, MouseEvent, SyntheticEvent } from 'react';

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

  const baseButton =
    'px-4 py-2 rounded-lg text-sm font-semibold shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-surface-900 transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.97] disabled:active:scale-100';
  const cancelClass = `${baseButton} bg-white dark:bg-surface-800 border-2 border-surface-light-500 dark:border dark:border-surface-700 text-slate-900 dark:text-zinc-200 hover:bg-surface-light-200 dark:hover:bg-surface-700 focus-visible:ring-accent-500`;
  const confirmClass = danger
    ? `${baseButton} bg-red-700 border-2 border-red-700 text-white hover:bg-red-800 hover:border-red-800 focus-visible:ring-red-600`
    : `${baseButton} bg-accent-500 border-2 border-accent-500 text-slate-950 hover:bg-accent-400 focus-visible:ring-accent-500`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={messageId}
      onCancel={handleCancel}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl p-0 bg-white dark:bg-surface-800 text-slate-900 dark:text-zinc-100 border-2 border-surface-light-500 dark:border dark:border-surface-700 shadow-2xl"
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-2">
          <h2 id={titleId} className="font-display font-bold text-base">
            {title}
          </h2>
          <p id={messageId} className="text-sm text-slate-700 dark:text-zinc-300 break-words">
            {message}
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" ref={cancelRef} onClick={onCancel} className={cancelClass}>
            {cancelLabel}
          </button>
          <button type="button" onClick={onConfirm} className={confirmClass}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
