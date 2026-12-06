import { formatRD, SIGNO_MENOS } from '@cuadre/shared';
import { cn } from '../../lib/cn';

export type AmountTipo = 'ingreso' | 'gasto' | 'neutro';

export interface AmountProps {
  /** Monto en centavos. Para `ingreso` y `gasto` se usa su valor absoluto: el signo lo da el tipo. */
  cents: number;
  tipo?: AmountTipo;
  size?: 'md' | 'xl';
  className?: string;
}

const COLOR: Record<AmountTipo, string> = {
  ingreso: 'text-positivo',
  gasto: 'text-danger',
  neutro: 'text-ink',
};

/**
 * Muestra un monto como `+ RD$ 1,250.00`. Ingreso y gasto nunca se distinguen solo por color:
 * siempre llevan signo `+` / `−`.
 */
export function Amount({ cents, tipo = 'neutro', size = 'md', className }: AmountProps) {
  const signo = tipo === 'ingreso' ? '+' : tipo === 'gasto' || cents < 0 ? SIGNO_MENOS : '';
  // formatRD devuelve "RD$ 1,250.00": separamos el prefijo para mostrarlo pequeño.
  const numero = formatRD(Math.abs(cents)).replace('RD$ ', '');

  return (
    <span
      className={cn(
        'inline-flex items-baseline gap-1 font-extrabold tabular whitespace-nowrap',
        size === 'xl' ? 'text-monto-xl' : 'text-titulo-2',
        COLOR[tipo],
        className,
      )}
    >
      {signo && <span>{signo}</span>}
      <span className="text-etiqueta text-ink-muted">RD$</span>
      <span>{numero}</span>
    </span>
  );
}
