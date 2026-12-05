import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface ChipProps {
  activo: boolean;
  onClick: () => void;
  children: ReactNode;
}

/** Filtro de una fila de chips (`aria-pressed`): el activo lleva borde y fondo, no solo color. */
export function Chip({ activo, onClick, children }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={cn(
        'flex h-12 shrink-0 items-center gap-1 rounded-full border px-4 text-etiqueta whitespace-nowrap transition',
        activo
          ? 'border-brand bg-brand-soft text-brand-ink'
          : 'border-line-strong text-ink hover:bg-surface-sunken',
      )}
    >
      {children}
    </button>
  );
}
