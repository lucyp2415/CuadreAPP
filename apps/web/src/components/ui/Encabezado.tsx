import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

export interface EncabezadoProps {
  titulo: string;
  /** Ruta a la que vuelve la flecha. Sin ella, no hay flecha. */
  volverA?: string;
  /** Texto accesible de la flecha: "Volver a Inventario". */
  volverLabel?: string;
  /** Acción a la derecha (p. ej. botón "Nuevo"). */
  accion?: ReactNode;
}

/** Título de pantalla con flecha para volver y una acción opcional. */
export function Encabezado({ titulo, volverA, volverLabel = 'Volver', accion }: EncabezadoProps) {
  return (
    <header className="flex items-center gap-2">
      {volverA && (
        <Link
          to={volverA}
          aria-label={volverLabel}
          className="-ml-3 flex h-12 w-12 shrink-0 items-center justify-center rounded-md text-ink hover:bg-surface-sunken"
        >
          <ArrowLeft size={24} strokeWidth={1.75} aria-hidden />
        </Link>
      )}
      <h1 className="min-w-0 flex-1 truncate text-titulo-1">{titulo}</h1>
      {accion}
    </header>
  );
}
