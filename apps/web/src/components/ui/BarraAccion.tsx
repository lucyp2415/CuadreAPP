import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface BarraAccionProps {
  children: ReactNode;
  className?: string;
}

/**
 * Zona del botón principal: en móvil queda fija abajo, justo encima de la navegación inferior
 * (sección 7: "botón principal a ancho completo y fijo abajo en móvil"). En ≥1024px va en línea.
 */
export function BarraAccion({ children, className }: BarraAccionProps) {
  return (
    <div
      className={cn(
        'sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-[5] -mx-4 flex flex-col gap-3 border-t border-line bg-surface px-4 py-3 sm:-mx-6 sm:px-6',
        'lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0',
        className,
      )}
    >
      {children}
    </div>
  );
}
