import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';

export type ButtonVariant = 'primary' | 'cobrar' | 'secondary' | 'danger';

const VARIANTES: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-on-brand hover:bg-brand-strong active:bg-brand-strong',
  // Mango: solo para el botón Cobrar del carrito (máximo una vez por pantalla).
  cobrar: 'bg-mango text-on-mango hover:brightness-95 active:brightness-90',
  secondary: 'border border-line-strong text-ink hover:bg-surface-sunken active:bg-surface-sunken',
  danger: 'border border-danger text-danger hover:bg-danger-soft hover:text-danger-ink',
};

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
  /** Ancho completo (el botón principal en móvil). */
  block?: boolean;
}

export function Button({
  variant = 'primary',
  block = false,
  type = 'button',
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex h-12 min-w-12 items-center justify-center gap-2 rounded-md px-5 text-base font-bold transition',
        'disabled:cursor-not-allowed disabled:opacity-50',
        VARIANTES[variant],
        block && 'w-full',
        className,
      )}
      {...props}
    />
  );
}
