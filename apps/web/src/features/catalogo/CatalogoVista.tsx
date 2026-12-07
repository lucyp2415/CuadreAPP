import { type CategoriaCatalogo, formatRD } from '@cuadre/shared';
import { urlFoto } from '../../lib/fotos';
import { claveCategoria } from './catalogo-api';

function iniciales(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((palabra) => palabra.charAt(0).toUpperCase())
    .join('');
}

/** Productos por categoría con foto, nombre y precio: lo que ve el cliente. */
export function CatalogoVista({ categorias }: { categorias: CategoriaCatalogo[] }) {
  return (
    <div className="flex flex-col gap-8">
      {categorias.map((categoria) => (
        <section
          key={claveCategoria(categoria)}
          aria-labelledby={`cat-${claveCategoria(categoria)}`}
          className="flex flex-col gap-3"
        >
          <h2
            id={`cat-${claveCategoria(categoria)}`}
            className="flex items-baseline justify-between gap-3 border-b-2 border-brand pb-1"
          >
            <span className="text-titulo-2">{categoria.nombre}</span>
            <span className="text-sm text-ink-muted">
              {categoria.productos.length === 1
                ? '1 producto'
                : `${String(categoria.productos.length)} productos`}
            </span>
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {categoria.productos.map((producto) => {
              const foto = urlFoto(producto.imagenUrl);
              return (
                <li
                  key={producto.id}
                  className="flex flex-col gap-2 rounded-lg border border-line bg-surface-raised p-3 shadow-card"
                >
                  {foto ? (
                    <img
                      src={foto}
                      alt={producto.nombre}
                      loading="lazy"
                      className="aspect-square w-full rounded-md object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="flex aspect-square w-full items-center justify-center rounded-md bg-brand-soft text-titulo-1 text-brand-ink"
                    >
                      {iniciales(producto.nombre)}
                    </span>
                  )}
                  <span className="line-clamp-2 min-h-10 text-etiqueta text-ink">
                    {producto.nombre}
                  </span>
                  <span className="text-cuerpo font-extrabold tabular text-ink">
                    {formatRD(producto.precio)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
