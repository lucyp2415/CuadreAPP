import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface EmptyStateProps {
  icon: LucideIcon;
  titulo: string;
  children?: ReactNode;
  /** Botón o enlace con el siguiente paso ("Agregar producto"). */
  accion?: ReactNode;
  className?: string;
}

/** Pantalla vacía: dice qué falta y ofrece el siguiente paso. */
export function EmptyState({ icon: Icono, titulo, children, accion, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-lg border border-dashed border-line-strong px-6 py-10 text-center',
        className,
      )}
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-brand-ink">
        <Icono size={28} strokeWidth={1.75} aria-hidden />
      </span>
      <h2 className="text-titulo-2">{titulo}</h2>
      {children && <div className="max-w-sm text-cuerpo text-ink-muted">{children}</div>}
      {accion && <div className="mt-2">{accion}</div>}
    </div>
  );
}
