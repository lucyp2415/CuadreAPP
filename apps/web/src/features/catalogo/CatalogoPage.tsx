import {
  Copy,
  ExternalLink,
  FileDown,
  Link2,
  Link2Off,
  PackageOpen,
  RefreshCw,
} from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Aviso, Button, Chip, Dialogo, EmptyState, Encabezado, Tarjeta } from '../../components/ui';
import { useSesion } from '../auth/sesion';
import {
  claveCategoria,
  filtrarCategorias,
  leerElegidas,
  urlPublica,
  useApagarEnlace,
  useCatalogo,
  useCrearEnlace,
  useEnlaceCatalogo,
} from './catalogo-api';
import { CatalogoVista } from './CatalogoVista';

type Confirmando = 'cambiar' | 'apagar' | null;

function EnlaceCatalogo({ elegidas }: { elegidas: string[] }) {
  const esDueno = useSesion((s) => s.usuario?.rol === 'DUENO');
  const enlace = useEnlaceCatalogo();
  const crear = useCrearEnlace();
  const apagar = useApagarEnlace();
  const [confirmando, setConfirmando] = useState<Confirmando>(null);
  const [copiado, setCopiado] = useState<'si' | 'error' | null>(null);

  if (enlace.isPending) return <p className="text-cuerpo text-ink-muted">Cargando enlace…</p>;
  if (enlace.isError) return <Aviso tipo="error">{enlace.error.message}</Aviso>;

  const token = enlace.data.token;
  const error = crear.error ?? apagar.error;

  if (!token) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-cuerpo text-ink-muted">
          Con un enlace, tus clientes ven el catálogo en el celular, siempre con los precios al día.
          Solo lo ve quien lo recibe.
        </p>
        {esDueno ? (
          <Button
            disabled={crear.isPending}
            onClick={() => {
              crear.mutate();
            }}
          >
            <Link2 size={20} strokeWidth={1.75} aria-hidden />
            {crear.isPending ? 'Creando enlace…' : 'Crear enlace'}
          </Button>
        ) : (
          <p className="text-cuerpo">El dueño del negocio todavía no ha creado el enlace.</p>
        )}
        {error && <Aviso tipo="error">{error.message}</Aviso>}
      </div>
    );
  }

  const url = urlPublica(token, elegidas);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-cuerpo text-ink-muted">
        {elegidas.length > 0
          ? 'Este enlace muestra solo las categorías que elegiste arriba.'
          : 'Este enlace muestra todas las categorías.'}
      </p>
      <output
        aria-label="Enlace del catálogo"
        className="block rounded-md border border-line bg-surface-sunken p-3 text-sm break-all"
      >
        {url}
      </output>
      <div className="grid gap-3 sm:grid-cols-2">
        <Button
          onClick={() => {
            navigator.clipboard.writeText(url).then(
              () => {
                setCopiado('si');
              },
              () => {
                setCopiado('error');
              },
            );
          }}
        >
          <Copy size={20} strokeWidth={1.75} aria-hidden />
          Copiar enlace
        </Button>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-12 items-center justify-center gap-2 rounded-md border border-line-strong px-4 text-base font-bold text-ink hover:bg-surface-sunken"
        >
          <ExternalLink size={20} strokeWidth={1.75} aria-hidden />
          Ver como cliente
        </a>
      </div>
      <div aria-live="polite">
        {copiado === 'si' && (
          <Aviso tipo="exito">Enlace copiado. Pégalo en el chat de WhatsApp.</Aviso>
        )}
        {copiado === 'error' && (
          <Aviso tipo="error">No se pudo copiar. Selecciona el enlace y cópialo a mano.</Aviso>
        )}
      </div>
      {esDueno && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Button
            variant="secondary"
            onClick={() => {
              setConfirmando('cambiar');
            }}
          >
            <RefreshCw size={20} strokeWidth={1.75} aria-hidden />
            Cambiar enlace
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setConfirmando('apagar');
            }}
          >
            <Link2Off size={20} strokeWidth={1.75} aria-hidden />
            Apagar enlace
          </Button>
        </div>
      )}
      {error && <Aviso tipo="error">{error.message}</Aviso>}

      <Dialogo
        open={confirmando !== null}
        titulo={confirmando === 'apagar' ? '¿Apagar el enlace?' : '¿Cambiar el enlace?'}
        confirmar={confirmando === 'apagar' ? 'Apagar enlace' : 'Cambiar enlace'}
        peligro={confirmando === 'apagar'}
        ocupado={crear.isPending || apagar.isPending}
        onCerrar={() => {
          setConfirmando(null);
        }}
        onConfirmar={() => {
          const listo = {
            onSuccess: () => {
              setConfirmando(null);
              setCopiado(null);
            },
          };
          if (confirmando === 'apagar') apagar.mutate(undefined, listo);
          else crear.mutate(undefined, listo);
        }}
      >
        {confirmando === 'apagar'
          ? 'Quien tenga el enlace ya no podrá ver el catálogo. Puedes crear uno nuevo cuando quieras.'
          : 'Se crea un enlace nuevo y el que ya compartiste deja de funcionar.'}
      </Dialogo>
    </div>
  );
}

/** Catálogo para clientes: por categoría, en PDF o con un enlace público. */
export function CatalogoPage() {
  const catalogo = useCatalogo();
  const [params, setParams] = useSearchParams();
  const elegidas = leerElegidas(params.get('categorias'));
  const [generando, setGenerando] = useState(false);
  const [errorPdf, setErrorPdf] = useState<string | null>(null);

  const elegir = (nuevas: string[]) => {
    setParams(nuevas.length > 0 ? { categorias: nuevas.join(',') } : {}, { replace: true });
  };

  if (catalogo.isPending) {
    return <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando catálogo…</p>;
  }
  if (catalogo.isError) {
    return (
      <div className="flex flex-col gap-4">
        <Encabezado titulo="Catálogo" volverA="/mas" volverLabel="Volver a Más" />
        <Aviso tipo="error">{catalogo.error.message}</Aviso>
      </div>
    );
  }

  const datos = catalogo.data;
  const visibles = filtrarCategorias(datos.categorias, elegidas);
  const productos = visibles.reduce((suma, c) => suma + c.productos.length, 0);
  const sinFoto = visibles.reduce(
    (suma, c) => suma + c.productos.filter((p) => !p.imagenUrl).length,
    0,
  );

  const descargar = async () => {
    setGenerando(true);
    setErrorPdf(null);
    try {
      const { nombreArchivoCatalogo, pdfCatalogo } = await import('./pdf-catalogo');
      const elegido = { ...datos, categorias: visibles };
      const pdf = await pdfCatalogo(elegido);
      const enlace = document.createElement('a');
      enlace.href = URL.createObjectURL(pdf);
      enlace.download = nombreArchivoCatalogo(elegido);
      enlace.click();
      setTimeout(() => {
        URL.revokeObjectURL(enlace.href);
      }, 10_000);
    } catch {
      setErrorPdf('No pudimos crear el PDF. Revisa tu internet e intenta de nuevo.');
    } finally {
      setGenerando(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Encabezado titulo="Catálogo" volverA="/mas" volverLabel="Volver a Más" />

      {datos.categorias.length === 0 ? (
        <EmptyState icon={PackageOpen} titulo="Todavía no hay productos">
          Agrega productos en Inventario y aquí aparecerán con su foto y precio.
        </EmptyState>
      ) : (
        <>
          <section aria-labelledby="titulo-categorias" className="flex flex-col gap-3">
            <h2 id="titulo-categorias" className="text-etiqueta">
              Categorías
            </h2>
            <div className="flex flex-wrap gap-2">
              <Chip
                activo={elegidas.length === 0}
                onClick={() => {
                  elegir([]);
                }}
              >
                Todas
              </Chip>
              {datos.categorias.map((categoria) => {
                const clave = claveCategoria(categoria);
                const activa = elegidas.includes(clave);
                return (
                  <Chip
                    key={clave}
                    activo={activa}
                    onClick={() => {
                      elegir(activa ? elegidas.filter((c) => c !== clave) : [...elegidas, clave]);
                    }}
                  >
                    {categoria.nombre}
                    <span className="text-ink-muted tabular"> ({categoria.productos.length})</span>
                  </Chip>
                );
              })}
            </div>
            <p className="text-sm text-ink-muted" aria-live="polite">
              {productos === 1 ? '1 producto' : `${String(productos)} productos`}
              {sinFoto > 0 && ` · ${String(sinFoto)} sin foto (salen con sus iniciales)`}
            </p>
          </section>

          <Tarjeta titulo="PDF para compartir o imprimir">
            <p className="-mt-2 text-cuerpo text-ink-muted">
              Foto, nombre y precio de cada producto, por categoría.
            </p>
            <Button
              block
              disabled={generando || productos === 0}
              onClick={() => {
                void descargar();
              }}
            >
              <FileDown size={20} strokeWidth={1.75} aria-hidden />
              {generando ? 'Preparando el PDF…' : 'Descargar PDF'}
            </Button>
            {errorPdf && <Aviso tipo="error">{errorPdf}</Aviso>}
          </Tarjeta>

          <Tarjeta titulo="Enlace para clientes">
            <EnlaceCatalogo elegidas={elegidas} />
          </Tarjeta>

          <section aria-labelledby="titulo-vista" className="flex flex-col gap-4">
            <h2 id="titulo-vista" className="text-titulo-2">
              Así lo ven tus clientes
            </h2>
            <CatalogoVista categorias={visibles} />
          </section>
        </>
      )}
    </div>
  );
}
