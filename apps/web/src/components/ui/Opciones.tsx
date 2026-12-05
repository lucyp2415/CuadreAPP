import { useId } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { cn } from '../../lib/cn';

export interface Opcion {
  valor: string;
  label: string;
  detalle?: string;
}

export interface OpcionesProps {
  legend: string;
  opciones: Opcion[];
  /** `register('campo')` de React Hook Form. */
  registro: UseFormRegisterReturn;
  /** Una columna (lista) o dos (cuadrícula). */
  columnas?: 1 | 2;
  hint?: string;
  error?: string;
  disabled?: boolean;
}

/**
 * Elegir una opción entre pocas con tarjetas grandes (radios nativos, ≥ 56px de alto).
 * La elegida se marca con borde, fondo y el punto del radio, no solo con color.
 */
export function Opciones({
  legend,
  opciones,
  registro,
  columnas = 1,
  hint,
  error,
  disabled,
}: OpcionesProps) {
  const id = useId();
  return (
    <fieldset
      disabled={disabled}
      aria-describedby={hint ? `${id}-hint` : undefined}
      className="flex flex-col gap-2 disabled:opacity-60"
    >
      <legend className="mb-1 text-etiqueta text-ink">{legend}</legend>
      <div className={cn('grid gap-2', columnas === 2 && 'grid-cols-2 gap-3')}>
        {opciones.map(({ valor, label, detalle }) => (
          <label
            key={valor}
            className={cn(
              'flex min-h-14 cursor-pointer items-center gap-3 rounded-md border border-line-strong px-4 py-2 transition',
              'has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:text-brand-ink',
              'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus',
              'has-[:disabled]:cursor-not-allowed',
            )}
          >
            <input
              type="radio"
              value={valor}
              className="h-5 w-5 shrink-0 accent-brand"
              {...registro}
            />
            <span className="flex flex-col">
              <span className="text-cuerpo font-semibold">{label}</span>
              {detalle && <span className="text-sm">{detalle}</span>}
            </span>
          </label>
        ))}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger-ink">
          {error}
        </p>
      )}
    </fieldset>
  );
}
