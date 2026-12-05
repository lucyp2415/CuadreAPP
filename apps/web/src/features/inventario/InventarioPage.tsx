import { formatRD, type ProductoDatos } from '@cuadre/shared';
import { ChevronRight, PackageOpen, Plus, Search, Tags, TriangleAlert } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { Aviso, Badge, Button, EmptyState, Encabezado } from '../../components/ui';
import { cn } from '../../lib/cn';
import { useDebounced } from '../../lib/useDebounced';
import { useSesion } from '../auth/sesion';
import {
  type FiltrosProductos,
  useCantidadAgotados,
  useCategorias,
  useProductos,
} from './inventario-api';

function iniciales(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((palabra) => palabra.charAt(0).toUpperCase())
    .join('');
}

function Existencias({ cantidad }: { cantidad: number }) {
  if (cantidad <= 0) return <Badge variant="vencido">Agotado</Badge>;
  return (
    <span className="text-sm text-ink-muted tabular">
      {cantidad} {cantidad === 1 ? 'disponible' : 'disponibles'}
    </span>
  );
}

function ContenidoFila({ producto }: { producto: ProductoDatos }) {
  const detalle = [producto.categoria?.nombre, producto.codigo].filter(Boolean).join(' · ');
  return (
    <>
      <span
        aria-hidden
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-brand-soft text-etiqueta font-bold text-brand-ink"
      >
        {iniciales(producto.nombre)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-cuerpo font-semibold break-words">
          {producto.nombre}
        </span>
        {detalle && <span className="truncate text-sm text-ink-muted">{detalle}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-cuerpo font-extrabold tabular">{formatRD(producto.precio)}</span>
        {producto.activo ? (
          <Existencias cantidad={producto.existencias} />
        ) : (
          <Badge variant="neutral">Desactivado</Badge>
        )}
      </span>
    </>
  );
}

function Chip({
  activo,
  onClick,
  children,
}: {
  activo: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={cn(
        'flex h-12 shrink-0 items-center gap-1 rounded-full border px-4 text-etiqueta whitespace-nowrap transition',
        activo
          ? 'border-brand bg-brand-soft text-brand-ink'
          : 'border-line-strong text-ink hover:bg-surface-sunken',
      )}
    >
      {children}
    </button>
  );
}

/** Pantalla 8 (sección 6): lista de productos, búsqueda, filtros y alerta de agotados. */
export function InventarioPage() {
  const esDueno = useSesion((s) => s.usuario?.rol === 'DUENO');
  const [params, setParams] = useSearchParams();
  const categoriaId = params.get('categoria') ?? undefined;
  const agotados = params.get('agotados') === '1';
  const desactivados = esDueno && params.get('desactivados') === '1';

  const [texto, setTexto] = useState(params.get('buscar') ?? '');
  const buscar = useDebounced(texto.trim());

  // La búsqueda queda en la URL: al volver de un producto se conserva.
  const buscarEnUrl = params.get('buscar') ?? '';
  useEffect(() => {
    // Sin cambios no se navega: así no se pierde el aviso que trae la ubicación.
    if (buscar === buscarEnUrl) return;
    setParams(
      (actual) => {
        const nuevo = new URLSearchParams(actual);
        if (buscar) nuevo.set('buscar', buscar);
        else nuevo.delete('buscar');
        return nuevo;
      },
      { replace: true },
    );
  }, [buscar, buscarEnUrl, setParams]);

  const filtrar = (cambio: {
    categoria?: string | null;
    agotados?: boolean;
    desactivados?: boolean;
  }) => {
    setParams(
      (actual) => {
        const nuevo = new URLSearchParams(actual);
        if (cambio.categoria !== undefined) {
          if (cambio.categoria) nuevo.set('categoria', cambio.categoria);
          else nuevo.delete('categoria');
        }
        if (cambio.agotados !== undefined) {
          if (cambio.agotados) nuevo.set('agotados', '1');
          else nuevo.delete('agotados');
        }
        if (cambio.desactivados !== undefined) {
          if (cambio.desactivados) nuevo.set('desactivados', '1');
          else nuevo.delete('desactivados');
        }
        return nuevo;
      },
      { replace: true },
    );
  };

  const filtros: FiltrosProductos = {
    buscar: buscar === '' ? undefined : buscar,
    categoriaId,
    agotados,
    desactivados,
  };
  const productos = useProductos(filtros);
  const categorias = useCategorias();
  const cantidadAgotados = useCantidadAgotados();

  // Mensaje al volver de crear o desactivar un producto.
  const estado = useLocation().state as {
    aviso?: string;
    enlace?: { to: string; texto: string };
  } | null;

  const lista = productos.data?.pages.flatMap((p) => p.items) ?? [];
  const total = productos.data?.pages[0]?.total;
  const hayFiltros = buscar !== '' || categoriaId !== undefined || agotados || desactivados;

  return (
    <div className="flex flex-col gap-4">
      <Encabezado
        titulo="Inventario"
        accion={
          esDueno ? (
            <Link
              to="/inventario/nuevo"
              className="inline-flex h-12 items-center gap-2 rounded-md bg-brand px-4 text-base font-bold text-on-brand hover:bg-brand-strong"
            >
              <Plus size={20} strokeWidth={1.75} aria-hidden />
              Nuevo
            </Link>
          ) : undefined
        }
      />

      {estado?.aviso && (
        <Aviso tipo="exito">
          {estado.aviso}{' '}
          {estado.enlace && (
            <Link to={estado.enlace.to} className="font-bold underline underline-offset-4">
              {estado.enlace.texto}
            </Link>
          )}
        </Aviso>
      )}

      {!agotados && (cantidadAgotados.data ?? 0) > 0 && (
        <div className="flex items-center gap-3 rounded-md bg-danger-soft px-4 py-3 text-danger-ink">
          <TriangleAlert size={20} strokeWidth={1.75} aria-hidden className="shrink-0" />
          <p className="flex-1 text-etiqueta">
            {cantidadAgotados.data === 1
              ? 'Tienes 1 producto agotado.'
              : `Tienes ${String(cantidadAgotados.data)} productos agotados.`}
          </p>
          <button
            type="button"
            onClick={() => {
              filtrar({ agotados: true });
            }}
            className="h-12 shrink-0 px-2 text-etiqueta font-bold underline underline-offset-4"
          >
            Ver cuáles
          </button>
        </div>
      )}

      <div className="relative">
        <label htmlFor="buscar-producto" className="sr-only">
          Buscar producto por nombre o código
        </label>
        <Search
          size={20}
          strokeWidth={1.75}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-muted"
        />
        <input
          id="buscar-producto"
          type="search"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
          }}
          placeholder="Buscar por nombre o código"
          autoComplete="off"
          className="h-12 w-full rounded-md border border-line-strong bg-surface-sunken pr-4 pl-12 text-cuerpo text-ink placeholder:text-ink-muted"
        />
      </div>

      <div role="group" aria-label="Filtrar" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <Chip
          activo={!categoriaId && !agotados && !desactivados}
          onClick={() => {
            filtrar({ categoria: null, agotados: false, desactivados: false });
          }}
        >
          Todos
        </Chip>
        <Chip
          activo={agotados}
          onClick={() => {
            filtrar({ agotados: !agotados, desactivados: false });
          }}
        >
          Agotados
          {cantidadAgotados.data !== undefined && (
            <span className="tabular">({cantidadAgotados.data})</span>
          )}
        </Chip>
        {categorias.data?.map((c) => (
          <Chip
            key={c.id}
            activo={categoriaId === c.id}
            onClick={() => {
              filtrar({ categoria: categoriaId === c.id ? null : c.id });
            }}
          >
            {c.nombre}
          </Chip>
        ))}
        {esDueno && (
          <Chip
            activo={desactivados}
            onClick={() => {
              filtrar({ desactivados: !desactivados, agotados: false });
            }}
          >
            Desactivados
          </Chip>
        )}
        {esDueno && (
          <Link
            to="/inventario/categorias"
            className="flex h-12 shrink-0 items-center gap-1 rounded-full px-4 text-etiqueta text-brand underline underline-offset-4"
          >
            <Tags size={18} strokeWidth={1.75} aria-hidden />
            Categorías
          </Link>
        )}
      </div>

      {productos.isError ? (
        <Aviso tipo="error">{productos.error.message}</Aviso>
      ) : productos.isPending ? (
        <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando productos…</p>
      ) : lista.length === 0 ? (
        hayFiltros ? (
          <EmptyState icon={Search} titulo="No encontramos productos">
            {buscar
              ? `Nada coincide con “${buscar}”. Revisa cómo lo escribiste o quita los filtros.`
              : 'No hay productos con este filtro.'}
          </EmptyState>
        ) : (
          <EmptyState
            icon={PackageOpen}
            titulo="Todavía no tienes productos"
            accion={
              esDueno ? (
                <Link
                  to="/inventario/nuevo"
                  className="inline-flex h-12 items-center gap-2 rounded-md bg-brand px-5 text-base font-bold text-on-brand hover:bg-brand-strong"
                >
                  <Plus size={20} strokeWidth={1.75} aria-hidden />
                  Agregar producto
                </Link>
              ) : undefined
            }
          >
            {esDueno
              ? 'Agrega lo que vendes con su precio y cuántos tienes.'
              : 'El dueño del negocio todavía no ha agregado productos.'}
          </EmptyState>
        )
      ) : (
        <>
          <p className="text-sm text-ink-muted" aria-live="polite">
            {total === 1 ? '1 producto' : `${String(total)} productos`}
          </p>
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised shadow-card">
            {lista.map((producto) => (
              <li key={producto.id}>
                {esDueno ? (
                  <Link
                    to={`/inventario/${producto.id}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-surface-sunken"
                  >
                    <ContenidoFila producto={producto} />
                    <ChevronRight
                      size={20}
                      strokeWidth={1.75}
                      aria-hidden
                      className="shrink-0 text-ink-muted"
                    />
                  </Link>
                ) : (
                  <div className="flex min-h-16 items-center gap-3 px-4 py-3">
                    <ContenidoFila producto={producto} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          {productos.hasNextPage && (
            <Button
              variant="secondary"
              block
              disabled={productos.isFetchingNextPage}
              onClick={() => {
                void productos.fetchNextPage();
              }}
            >
              {productos.isFetchingNextPage ? 'Cargando…' : 'Ver más productos'}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
