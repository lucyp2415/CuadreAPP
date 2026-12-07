import { formatRD } from '@cuadre/shared';
import { Minus, PackageOpen, Pencil, Plus, Search, ShoppingCart, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Aviso,
  BarraAccion,
  Button,
  Chip,
  EmptyState,
  Encabezado,
  Input,
  MoneyInput,
  ProductTile,
  Sheet,
} from '../../components/ui';
import { cn } from '../../lib/cn';
import { urlFoto } from '../../lib/fotos';
import { useDebounced } from '../../lib/useDebounced';
import { ESCRITORIO, useMediaQuery } from '../../lib/useMediaQuery';
import { AvisoCajaCerrada } from '../caja/AvisoCajaCerrada';
import { useCajaActual } from '../caja/caja-api';
import { useCategorias, useProductos } from '../inventario/inventario-api';
import { useNegocio } from '../negocio/negocio-api';
import { articulosDe, type LineaCarrito, precioCambiado, totalesDe, useCarrito } from './carrito';

function textoArticulos(n: number): string {
  return `${String(n)} ${n === 1 ? 'artículo' : 'artículos'}`;
}

function VentaLibreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const agregarLibre = useCarrito((s) => s.agregarLibre);
  const [monto, setMonto] = useState(0);
  const [nombre, setNombre] = useState('');

  const cerrar = () => {
    setMonto(0);
    setNombre('');
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={cerrar}
      title="Venta libre"
      footer={
        <Button
          block
          disabled={monto <= 0}
          onClick={() => {
            agregarLibre(monto, nombre);
            cerrar();
          }}
        >
          Agregar {formatRD(monto)}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-muted">Vende un monto sin escoger producto.</p>
        <Input
          label="Qué vendiste (opcional)"
          value={nombre}
          maxLength={80}
          placeholder="Venta libre"
          onChange={(e) => {
            setNombre(e.target.value);
          }}
        />
        <MoneyInput label="Monto" value={monto} onChange={setMonto} />
      </div>
    </Sheet>
  );
}

function LineaDelCarrito({
  linea,
  limite,
}: {
  linea: LineaCarrito;
  /** Máximo que se puede vender si el negocio no permite vender sin existencias. */
  limite: number | null;
}) {
  const cambiarCantidad = useCarrito((s) => s.cambiarCantidad);
  const cambiarPrecio = useCarrito((s) => s.cambiarPrecio);
  const quitar = useCarrito((s) => s.quitar);
  const tope = limite !== null && linea.cantidad >= limite;
  const [editando, setEditando] = useState(false);
  const [nuevoPrecio, setNuevoPrecio] = useState(0);
  const cambiado = precioCambiado(linea);

  return (
    <li className="flex flex-col gap-2 border-b border-line py-3 last:border-0">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0 text-cuerpo font-semibold break-words">{linea.nombre}</span>
        <span className="text-cuerpo font-extrabold whitespace-nowrap tabular">
          {formatRD(linea.precioUnit * linea.cantidad)}
        </span>
      </div>
      {linea.precioLista !== null && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {cambiado && (
            <span className="rounded-sm bg-brand-soft px-2 py-0.5 text-sm text-brand-ink">
              Precio especial · normal {formatRD(linea.precioLista)}
            </span>
          )}
          {!editando && (
            <button
              type="button"
              aria-label={`Cambiar precio de ${linea.nombre}`}
              onClick={() => {
                setNuevoPrecio(0);
                setEditando(true);
              }}
              className="flex min-h-12 items-center gap-1 text-etiqueta text-brand-ink underline underline-offset-4"
            >
              <Pencil size={16} strokeWidth={1.75} aria-hidden />
              Cambiar precio
            </button>
          )}
        </div>
      )}
      {editando && linea.precioLista !== null && (
        <div className="flex flex-col gap-3 rounded-md border border-line bg-surface-sunken p-3">
          <p className="text-sm text-ink-muted">
            Precio normal: <span className="tabular">{formatRD(linea.precioLista)}</span> c/u.
            Escribe el precio por unidad para esta venta.
          </p>
          <MoneyInput
            label={`Nuevo precio por unidad de ${linea.nombre}`}
            value={nuevoPrecio}
            onChange={setNuevoPrecio}
          />
          <Button
            block
            disabled={nuevoPrecio <= 0}
            onClick={() => {
              cambiarPrecio(linea.clave, nuevoPrecio);
              setEditando(false);
            }}
          >
            Usar {formatRD(nuevoPrecio)} c/u
          </Button>
          {cambiado && (
            <Button
              variant="secondary"
              block
              onClick={() => {
                cambiarPrecio(linea.clave, linea.precioLista ?? linea.precioUnit);
                setEditando(false);
              }}
            >
              Volver al precio normal
            </Button>
          )}
          <Button
            variant="secondary"
            block
            onClick={() => {
              setEditando(false);
            }}
          >
            Cancelar
          </Button>
        </div>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Quitar uno de ${linea.nombre}`}
          onClick={() => {
            cambiarCantidad(linea.clave, linea.cantidad - 1);
          }}
          className="flex h-12 w-12 items-center justify-center rounded-md border border-line-strong hover:bg-surface-sunken"
        >
          <Minus size={20} strokeWidth={1.75} aria-hidden />
        </button>
        <span
          aria-label={`Cantidad de ${linea.nombre}`}
          className="min-w-10 text-center text-titulo-2 tabular"
        >
          {linea.cantidad}
        </span>
        <button
          type="button"
          aria-label={`Agregar uno de ${linea.nombre}`}
          disabled={tope}
          onClick={() => {
            cambiarCantidad(linea.clave, linea.cantidad + 1);
          }}
          className="flex h-12 w-12 items-center justify-center rounded-md border border-line-strong hover:bg-surface-sunken disabled:opacity-40"
        >
          <Plus size={20} strokeWidth={1.75} aria-hidden />
        </button>
        <span className="flex-1 text-sm text-ink-muted tabular">
          {tope ? `Solo hay ${String(limite)}` : `${formatRD(linea.precioUnit)} c/u`}
        </span>
        <button
          type="button"
          aria-label={`Sacar ${linea.nombre} del carrito`}
          onClick={() => {
            quitar(linea.clave);
          }}
          className="flex h-12 w-12 items-center justify-center rounded-md text-danger hover:bg-danger-soft"
        >
          <Trash2 size={20} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
    </li>
  );
}

/** Líneas del carrito, totales y botones; lo usan la hoja (móvil) y el panel lateral (escritorio). */
function ContenidoCarrito({
  lineas,
  limiteDe,
  onVaciar,
}: {
  lineas: LineaCarrito[];
  limiteDe: (linea: LineaCarrito) => number | null;
  onVaciar: () => void;
}) {
  if (lineas.length === 0) {
    return (
      <p className="py-6 text-center text-cuerpo text-ink-muted">
        El carrito está vacío. Toca un producto para agregarlo.
      </p>
    );
  }
  return (
    <>
      <ul aria-label="Productos en el carrito">
        {lineas.map((l) => (
          <LineaDelCarrito key={l.clave} linea={l} limite={limiteDe(l)} />
        ))}
      </ul>
      <Button variant="danger" block className="mt-3" onClick={onVaciar}>
        Vaciar carrito
      </Button>
    </>
  );
}

function TotalesCarrito({
  totales,
  cajaCerrada,
  onCobrar,
  className,
}: {
  totales: { subtotal: number; itbis: number; total: number };
  cajaCerrada: boolean;
  onCobrar: () => void;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <dl className="flex flex-col gap-1 text-sm text-ink-muted">
        <div className="flex justify-between">
          <dt>Subtotal</dt>
          <dd className="tabular">{formatRD(totales.subtotal)}</dd>
        </div>
        <div className="flex justify-between">
          <dt>ITBIS</dt>
          <dd className="tabular">{formatRD(totales.itbis)}</dd>
        </div>
      </dl>
      <Button variant="cobrar" block disabled={cajaCerrada} onClick={onCobrar}>
        <span aria-live="polite">Cobrar {formatRD(totales.total)}</span>
      </Button>
    </div>
  );
}

/** Pantalla 3 (sección 6): nueva venta. */ export function VenderPage() {
  const navigate = useNavigate();
  const escritorio = useMediaQuery(ESCRITORIO);
  const negocio = useNegocio().data;
  const permitirSinStock = negocio?.permitirVentaSinStock ?? true;
  const lineas = useCarrito((s) => s.lineas);
  const agregarProducto = useCarrito((s) => s.agregarProducto);
  const vaciar = useCarrito((s) => s.vaciar);

  const [texto, setTexto] = useState('');
  const buscar = useDebounced(texto.trim());
  const [categoriaId, setCategoriaId] = useState<string | undefined>();
  const [carritoAbierto, setCarritoAbierto] = useState(false);
  const [libreAbierta, setLibreAbierta] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const productos = useProductos({ buscar: buscar === '' ? undefined : buscar, categoriaId });
  const categorias = useCategorias();
  const lista = productos.data?.pages.flatMap((p) => p.items) ?? [];

  // Sin caja abierta no se vende (mientras carga, no se bloquea).
  const cajaCerrada = useCajaActual().data?.caja === null;
  const totales = totalesDe(lineas, negocio?.preciosIncluyenItbis ?? true);
  const articulos = articulosDe(lineas);
  const enCarrito = (id: string) => lineas.find((l) => l.productoId === id)?.cantidad ?? 0;
  const limiteDe = (linea: LineaCarrito) =>
    permitirSinStock || linea.existencias === null ? null : Math.max(linea.existencias, 0);

  const cobrar = () => {
    setCarritoAbierto(false);
    void navigate('/vender/cobro');
  };

  const productosYBusqueda = (
    <div className="@container flex min-w-0 flex-col gap-4">
      <Encabezado
        titulo="Nueva venta"
        accion={
          <Button
            variant="secondary"
            onClick={() => {
              setLibreAbierta(true);
            }}
          >
            <Plus size={20} strokeWidth={1.75} aria-hidden />
            Venta libre
          </Button>
        }
      />

      {cajaCerrada && <AvisoCajaCerrada />}

      <div className="relative">
        <Search
          size={20}
          strokeWidth={1.75}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
        />
        <input
          type="search"
          aria-label="Buscar producto por nombre o código"
          placeholder="Buscar producto o código"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
          }}
          className="h-12 w-full rounded-md border border-line-strong bg-surface-raised pr-3 pl-10 text-cuerpo text-ink placeholder:text-ink-muted"
        />
      </div>

      {(categorias.data?.length ?? 0) > 0 && (
        <div
          role="group"
          aria-label="Filtrar por categoría"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
        >
          <Chip
            activo={categoriaId === undefined}
            onClick={() => {
              setCategoriaId(undefined);
            }}
          >
            Todos
          </Chip>
          {categorias.data?.map((c) => (
            <Chip
              key={c.id}
              activo={categoriaId === c.id}
              onClick={() => {
                setCategoriaId(categoriaId === c.id ? undefined : c.id);
              }}
            >
              {c.nombre}
            </Chip>
          ))}
        </div>
      )}

      <div aria-live="polite">{aviso && <Aviso tipo="error">{aviso}</Aviso>}</div>

      {productos.isError ? (
        <Aviso tipo="error">{productos.error.message}</Aviso>
      ) : productos.isPending ? (
        <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando productos…</p>
      ) : lista.length === 0 ? (
        <EmptyState
          icon={PackageOpen}
          titulo={buscar ? 'No hay productos con ese nombre' : 'Aún no tienes productos'}
        >
          Usa «Venta libre» para vender un monto sin producto.
        </EmptyState>
      ) : (
        <>
          <ul
            aria-label="Productos"
            // Columnas según el ancho que queda (con el carrito al lado en escritorio).
            className="grid grid-cols-2 gap-3 @md:grid-cols-3 @3xl:grid-cols-4"
          >
            {lista.map((p) => (
              <li key={p.id}>
                <ProductTile
                  nombre={p.nombre}
                  precio={p.precio}
                  existencias={p.existencias}
                  imagenUrl={urlFoto(p.imagenUrl)}
                  enCarrito={enCarrito(p.id)}
                  onSelect={() => {
                    if (!permitirSinStock && enCarrito(p.id) >= p.existencias) {
                      setAviso(
                        p.existencias <= 0
                          ? `${p.nombre} está agotado.`
                          : `Solo hay ${String(p.existencias)} de ${p.nombre}.`,
                      );
                      return;
                    }
                    setAviso(null);
                    agregarProducto(p);
                  }}
                />
              </li>
            ))}
          </ul>
          {productos.hasNextPage && (
            <Button
              variant="secondary"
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

      {!escritorio && lineas.length > 0 && (
        <BarraAccion className="flex-row">
          <Button
            variant="secondary"
            className="shrink-0"
            onClick={() => {
              setCarritoAbierto(true);
            }}
          >
            <ShoppingCart size={20} strokeWidth={1.75} aria-hidden />
            Carrito ({articulos})
          </Button>
          <Button variant="cobrar" className="flex-1" disabled={cajaCerrada} onClick={cobrar}>
            <span aria-live="polite">Cobrar {formatRD(totales.total)}</span>
          </Button>
        </BarraAccion>
      )}

      {!escritorio && (
        <Sheet
          open={carritoAbierto}
          onClose={() => {
            setCarritoAbierto(false);
          }}
          title={`Carrito · ${textoArticulos(articulos)}`}
          footer={
            lineas.length > 0 ? (
              <TotalesCarrito totales={totales} cajaCerrada={cajaCerrada} onCobrar={cobrar} />
            ) : undefined
          }
        >
          <ContenidoCarrito
            lineas={lineas}
            limiteDe={limiteDe}
            onVaciar={() => {
              vaciar();
              setCarritoAbierto(false);
            }}
          />
        </Sheet>
      )}

      <VentaLibreSheet
        open={libreAbierta}
        onClose={() => {
          setLibreAbierta(false);
        }}
      />
    </div>
  );

  if (!escritorio) return productosYBusqueda;

  // Escritorio: productos a la izquierda y el carrito siempre a la vista a la derecha.
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_22rem] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
      {productosYBusqueda}
      <aside
        aria-label="Carrito"
        className="sticky top-8 flex max-h-[calc(100dvh-4rem)] flex-col rounded-lg border border-line bg-surface-raised shadow-card"
      >
        <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 text-titulo-2">
          <ShoppingCart size={20} strokeWidth={1.75} aria-hidden />
          Carrito · {textoArticulos(articulos)}
        </h2>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
          <ContenidoCarrito lineas={lineas} limiteDe={limiteDe} onVaciar={vaciar} />
        </div>
        {lineas.length > 0 && (
          <TotalesCarrito
            totales={totales}
            cajaCerrada={cajaCerrada}
            onCobrar={cobrar}
            className="border-t border-line px-4 py-3"
          />
        )}
      </aside>
    </div>
  );
}
