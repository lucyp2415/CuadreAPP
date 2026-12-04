import { CircleAlert, CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface AvisoProps {
  tipo: 'error' | 'exito';
  children: ReactNode;
  className?: string;
}

/**
 * Mensaje de error o confirmación. Se anuncia a lectores de pantalla (`role="alert"` o
 * `status`) y lleva ícono además del color.
 */
export function Aviso({ tipo, children, className }: AvisoProps) {
  const Icono = tipo === 'error' ? CircleAlert : CircleCheck;
  return (
    <div
      role={tipo === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2 rounded-md px-4 py-3 text-etiqueta',
        tipo === 'error' ? 'bg-danger-soft text-danger-ink' : 'bg-brand-soft text-brand-ink',
        className,
      )}
    >
      <Icono size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
