import { formatRD, toCents } from '@cuadre/shared';
import { Delete } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '../../lib/cn';
import { aplicarTecla, centsATexto } from './teclado-dinero';

export interface MoneyInputProps {
  label: string;
  /** Valor en centavos. */
  value: number;
  onChange: (cents: number) => void;
  className?: string;
  /** Toma el foco al aparecer, para escribir con el teclado físico sin tocarlo antes. */
  autoFocus?: boolean;
}

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'borrar'] as const;

/**
 * Entrada de dinero con teclado numérico en pantalla (para "recibido", gastos, abonos).
 * Se escribe en pesos ("500" = RD$ 500.00) y emite centavos. También acepta el teclado físico.
 */
export function MoneyInput({ label, value, onChange, className, autoFocus }: MoneyInputProps) {
  const labelId = useId();
  const [texto, setTexto] = useState(() => centsATexto(value));
  const caja = useRef<HTMLOutputElement>(null);

  // Solo al aparecer: después no le roba el foco a lo que la persona toque.
  useEffect(() => {
    if (autoFocus) caja.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Si el valor cambia desde fuera (p. ej. se limpia el formulario), sincroniza el texto.
  const textoActual = toCents(texto || '0') === value ? texto : centsATexto(value);

  function presionar(tecla: string) {
    const nuevo = aplicarTecla(textoActual, tecla);
    setTexto(nuevo);
    const cents = toCents(nuevo || '0');
    if (cents !== value) onChange(cents);
  }

  return (
    <div role="group" aria-labelledby={labelId} className={cn('flex flex-col gap-3', className)}>
      <span id={labelId} className="text-etiqueta text-ink">
        {label}
      </span>
      <output
        tabIndex={0}
        ref={caja}
        aria-live="polite"
        onKeyDown={(e) => {
          const tecla = e.key === 'Backspace' ? 'borrar' : e.key === ',' ? '.' : e.key;
          if (tecla === 'borrar' || tecla === '.' || /^\d$/.test(tecla)) {
            e.preventDefault();
            presionar(tecla);
          }
        }}
        className="flex h-16 items-center justify-end rounded-md border border-line-strong bg-surface-sunken px-4 text-titulo-1 tabular text-ink focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-brand"
      >
        {formatRD(value)}
      </output>
      <div className="grid grid-cols-3 gap-2">
        {TECLAS.map((tecla) => (
          <button
            key={tecla}
            type="button"
            onClick={() => {
              presionar(tecla);
            }}
            aria-label={tecla === 'borrar' ? 'Borrar' : tecla === '.' ? 'Punto decimal' : tecla}
            className="flex h-14 items-center justify-center rounded-md border border-line bg-surface-raised text-titulo-2 text-ink tabular transition hover:bg-surface-sunken active:bg-surface-sunken"
          >
            {tecla === 'borrar' ? <Delete size={24} strokeWidth={1.75} aria-hidden /> : tecla}
          </button>
        ))}
      </div>
    </div>
  );
}
