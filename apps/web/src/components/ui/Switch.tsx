import { useId } from 'react';
import { cn } from '../../lib/cn';

export interface SwitchProps {
  label: string;
  /** Explicación corta debajo del label. */
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Interruptor sí/no (`role="switch"`). Toda la fila es el área táctil (≥ 48px) y el estado
 * se lee también como texto ("Sí"/"No"), no solo por la posición o el color.
 */
export function Switch({ label, hint, checked, onChange, disabled, className }: SwitchProps) {
  const id = useId();
  const hintId = `${id}-hint`;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={`${id}-label`}
      aria-describedby={hint ? hintId : undefined}
      disabled={disabled}
      onClick={() => {
        onChange(!checked);
      }}
      className={cn(
        'flex min-h-12 w-full items-center justify-between gap-4 rounded-md py-2 text-left',
        'disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
    >
      <span className="flex flex-col">
        <span id={`${id}-label`} className="text-cuerpo text-ink">
          {label}
        </span>
        {hint && (
          <span id={hintId} className="text-sm text-ink-muted">
            {hint}
          </span>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <span className="text-etiqueta text-ink-muted" aria-hidden>
          {checked ? 'Sí' : 'No'}
        </span>
        <span
          aria-hidden
          className={cn(
            'relative h-7 w-12 rounded-full border-2 transition',
            checked ? 'border-brand bg-brand' : 'border-line-strong bg-surface-sunken',
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 h-5 w-5 rounded-full shadow-card transition-all',
              checked ? 'left-[22px] bg-on-brand' : 'left-0.5 bg-line-strong',
            )}
          />
        </span>
      </span>
    </button>
  );
}
