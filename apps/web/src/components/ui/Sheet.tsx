import { X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { cn } from '../../lib/cn';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Zona fija abajo (p. ej. total y botón Cobrar). */
  footer?: ReactNode;
  className?: string;
}

/**
 * Hoja inferior (en celular) o ventana centrada (desde 640px) basada en `<dialog>` modal: atrapa el foco, cierra con Escape
 * y al tocar fuera.
 */
export function Sheet({ open, onClose, title, children, footer, className }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Toque en el fondo (fuera del contenido): cerrar.
        if (e.target === e.currentTarget) onClose();
      }}
      className={cn(
        'fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[85dvh] w-full max-w-lg overflow-hidden rounded-t-lg border-0 bg-surface-raised p-0 text-ink shadow-sheet',
        // Desde tableta/escritorio: ventana centrada en la pantalla, no pegada abajo.
        'sm:top-0 sm:my-auto sm:h-fit sm:rounded-lg',
        'backdrop:bg-night/60',
        className,
      )}
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div aria-hidden className="mx-auto mt-2 h-1 w-10 rounded-full bg-line-strong sm:hidden" />
        <header className="flex items-center justify-between gap-2 px-4 pt-2 pb-2">
          <h2 id={titleId} className="text-titulo-2">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-12 w-12 items-center justify-center rounded-md text-ink-muted hover:bg-surface-sunken"
          >
            <X size={24} strokeWidth={1.75} aria-hidden />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-4 pb-4">{children}</div>
        {footer && (
          <footer className="border-t border-line px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {footer}
          </footer>
        )}
      </div>
    </dialog>
  );
}
