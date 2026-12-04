import { useId } from 'react';

export interface CuadreSimboloProps {
  /** `color`: símbolo de marca. `mono`: una sola tinta (`currentColor`), casillas caladas. */
  variant?: 'color' | 'mono';
  size?: number;
  className?: string;
  /** Texto alternativo; si se omite, el símbolo es decorativo. */
  title?: string;
}

/**
 * Símbolo de Cuadre: cuadrado redondeado con cuadrícula 2×2 (caja 64, radio 16;
 * casillas de 14 con radio 4 y separación de 4, empezando en 16,16).
 * Mismo dibujo que public/cuadre-simbolo.svg y cuadre-simbolo-mono.svg.
 */
export function CuadreSimbolo({
  variant = 'color',
  size = 32,
  className,
  title,
}: CuadreSimboloProps) {
  const maskId = useId();
  const a11y = title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true };

  if (variant === 'mono') {
    return (
      <svg viewBox="0 0 64 64" width={size} height={size} className={className} {...a11y}>
        <mask id={maskId}>
          <rect width="64" height="64" rx="16" fill="#fff" />
          <rect x="16" y="16" width="14" height="14" rx="4" fill="#000" />
          <rect x="34" y="16" width="14" height="14" rx="4" fill="#000" fillOpacity=".45" />
          <rect x="16" y="34" width="14" height="14" rx="4" fill="#000" fillOpacity=".45" />
          <circle cx="41" cy="41" r="7" fill="#000" />
        </mask>
        <rect width="64" height="64" rx="16" fill="currentColor" mask={`url(#${maskId})`} />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} {...a11y}>
      <rect width="64" height="64" rx="16" fill="#0F7B5F" />
      <rect x="16" y="16" width="14" height="14" rx="4" fill="#FFFFFF" />
      <rect x="34" y="16" width="14" height="14" rx="4" fill="#FFFFFF" fillOpacity=".45" />
      <rect x="16" y="34" width="14" height="14" rx="4" fill="#FFFFFF" fillOpacity=".45" />
      <circle cx="41" cy="41" r="7" fill="#FFB627" />
    </svg>
  );
}
