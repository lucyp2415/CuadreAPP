import { type ReactNode, useEffect, useId, useRef } from 'react';
import { Button } from './Button';

export interface DialogoProps {
  open: boolean;
  titulo: string;
  children?: ReactNode;
  /** Texto del botón que confirma, con verbo: "Desactivar producto". */
  confirmar: string;
  cancelar?: string;
  /** Acción destructiva: el botón de confirmar va en rojo. */
  peligro?: boolean;
  /** Mientras se confirma, los botones quedan deshabilitados. */
  ocupado?: boolean;
  onConfirmar: () => void;
  onCerrar: () => void;
}

/**
 * Diálogo de confirmación (`<dialog>` modal con `role="alertdialog"`): atrapa el foco y cierra
 * con Escape. El foco empieza en Cancelar, para que un toque accidental no confirme.
 */
export function Dialogo({
  open,
  titulo,
  children,
  confirmar,
  cancelar = 'Cancelar',
  peligro = false,
  ocupado = false,
  onConfirmar,
  onCerrar,
}: DialogoProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelarRef = useRef<HTMLButtonElement>(null);
  const tituloId = useId();
  const textoId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      cancelarRef.current?.focus();
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={tituloId}
      aria-describedby={children ? textoId : undefined}
      onClose={onCerrar}
      onCancel={(e) => {
        e.preventDefault();
        if (!ocupado) onCerrar();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg border-0 bg-surface-raised p-0 text-ink shadow-sheet backdrop:bg-night/60"
    >
      <div className="flex flex-col gap-4 p-6">
        <h2 id={tituloId} className="text-titulo-2">
          {titulo}
        </h2>
        {children && (
          <div id={textoId} className="text-cuerpo text-ink-muted">
            {children}
          </div>
        )}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button ref={cancelarRef} variant="secondary" disabled={ocupado} onClick={onCerrar}>
            {cancelar}
          </Button>
          <Button variant={peligro ? 'danger' : 'primary'} disabled={ocupado} onClick={onConfirmar}>
            {confirmar}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
