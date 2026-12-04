import { type ComponentProps, useId } from 'react';
import { cn } from '../../lib/cn';

export interface InputProps extends ComponentProps<'input'> {
  /** Toda entrada lleva label visible (accesibilidad, sección 7). */
  label: string;
  hint?: string;
  error?: string;
}

export function Input({ label, hint, error, id, className, ...props }: InputProps) {
  const generado = useId();
  const inputId = id ?? generado;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={inputId} className="text-etiqueta text-ink">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          'h-12 w-full rounded-md border bg-surface-sunken px-4 text-cuerpo text-ink placeholder:text-ink-muted',
          error ? 'border-danger' : 'border-line-strong',
        )}
        {...props}
      />
      {hint && !error && (
        <p id={hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm font-semibold text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}
