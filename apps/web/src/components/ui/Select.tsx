import { ChevronDown } from 'lucide-react';
import { type ComponentProps, useId } from 'react';
import { cn } from '../../lib/cn';

export interface SelectProps extends ComponentProps<'select'> {
  label: string;
  hint?: string;
  error?: string;
}

/** Lista desplegable nativa (en el celular abre el selector del sistema), con label visible. */
export function Select({ label, hint, error, id, className, children, ...props }: SelectProps) {
  const generado = useId();
  const selectId = id ?? generado;
  const hintId = `${selectId}-hint`;
  const errorId = `${selectId}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={selectId} className="text-etiqueta text-ink">
        {label}
      </label>
      <div className="relative">
        <select
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'h-12 w-full appearance-none rounded-md border bg-surface-sunken pr-10 pl-4 text-cuerpo text-ink',
            error ? 'border-danger' : 'border-line-strong',
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          size={20}
          strokeWidth={1.75}
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-muted"
        />
      </div>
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
