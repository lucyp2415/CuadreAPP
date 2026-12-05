import { type ReactNode, useId } from 'react';
import { cn } from '../../lib/cn';

export interface TarjetaProps {
  titulo: string;
  children: ReactNode;
  className?: string;
}

/**
 * Sección con título sobre superficie elevada (Ajustes, detalle de producto…). El título le da
 * nombre a la región, así los lectores de pantalla pueden saltar entre secciones.
 */
export function Tarjeta({ titulo, children, className }: TarjetaProps) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-4 shadow-card sm:p-6',
        className,
      )}
    >
      <h2 id={id} className="text-titulo-2">
        {titulo}
      </h2>
      {children}
    </section>
  );
}
