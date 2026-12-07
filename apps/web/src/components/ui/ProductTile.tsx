import { formatRD } from '@cuadre/shared';
import { cn } from '../../lib/cn';

export interface ProductTileProps {
  nombre: string;
  /** Precio en centavos. */
  precio: number;
  existencias: number;
  imagenUrl?: string | null;
  /** Cantidad de este producto en el carrito; muestra la burbuja si es mayor que 0. */
  enCarrito?: number;
  onSelect?: () => void;
  className?: string;
}

function iniciales(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((palabra) => palabra.charAt(0).toUpperCase())
    .join('');
}

export function ProductTile({
  nombre,
  precio,
  existencias,
  imagenUrl,
  enCarrito = 0,
  onSelect,
  className,
}: ProductTileProps) {
  const agotado = existencias <= 0;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'relative flex w-full flex-col gap-2 rounded-lg border border-line bg-surface-raised p-3 text-left shadow-card transition',
        'hover:border-line-strong active:scale-[0.98]',
        className,
      )}
    >
      {imagenUrl ? (
        <img
          src={imagenUrl}
          alt=""
          loading="lazy"
          className="aspect-square w-full rounded-md object-cover"
        />
      ) : (
        <span
          aria-hidden
          className="flex aspect-square w-full items-center justify-center rounded-md bg-brand-soft text-titulo-1 text-brand-ink"
        >
          {iniciales(nombre)}
        </span>
      )}

      <span className="line-clamp-2 min-h-10 text-etiqueta text-ink">{nombre}</span>
      <span className="text-cuerpo font-extrabold tabular text-ink">{formatRD(precio)}</span>
      {agotado ? (
        <span className="self-start rounded-sm bg-danger-soft px-2 text-etiqueta text-danger-ink">
          Agotado
        </span>
      ) : (
        <span className="text-sm text-ink-muted tabular">{existencias} disponibles</span>
      )}

      {enCarrito > 0 && (
        <span
          aria-label={`${enCarrito} en el carrito`}
          className="absolute top-2 right-2 flex h-8 min-w-8 items-center justify-center rounded-full bg-brand px-2 text-etiqueta font-bold text-on-brand tabular shadow-card"
        >
          {enCarrito}
        </span>
      )}
    </button>
  );
}
