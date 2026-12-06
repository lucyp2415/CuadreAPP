import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type BadgeVariant = 'pagado' | 'fiado' | 'vencido' | 'neutral';

const VARIANTES: Record<BadgeVariant, string> = {
  pagado: 'bg-positivo-soft text-positivo-ink',
  fiado: 'bg-mango-soft text-mango-ink',
  vencido: 'bg-danger-soft text-danger-ink',
  neutral: 'border border-line bg-surface-sunken text-ink-muted',
};

const TEXTO_POR_DEFECTO: Record<BadgeVariant, string> = {
  pagado: 'Pagado',
  fiado: 'Fiado',
  vencido: 'Vencido',
  neutral: '',
};

export interface BadgeProps {
  variant?: BadgeVariant;
  /** Texto de la etiqueta; por defecto, el nombre de la variante. */
  children?: ReactNode;
  className?: string;
}

export function Badge({ variant = 'neutral', children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center rounded-sm px-2 text-etiqueta whitespace-nowrap',
        VARIANTES[variant],
        className,
      )}
    >
      {children ?? TEXTO_POR_DEFECTO[variant]}
    </span>
  );
}
