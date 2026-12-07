import { MapPin, Phone } from 'lucide-react';
import { useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { Aviso, Chip, CuadreSimbolo } from '../../components/ui';
import {
  claveCategoria,
  filtrarCategorias,
  leerElegidas,
  useCatalogoPublico,
} from './catalogo-api';
import { CatalogoVista } from './CatalogoVista';

/**
 * Catálogo que ven los clientes por el enlace público (`/c/:token`), sin cuenta. El negocio
 * puede mandar el enlace con categorías ya elegidas (`?categorias=`); el cliente puede cambiarlas.
 */
export function CatalogoPublicoPage() {
  const { token = '' } = useParams();
  const catalogo = useCatalogoPublico(token);
  const [params, setParams] = useSearchParams();
  const elegidas = leerElegidas(params.get('categorias'));
  const nombre = catalogo.data?.negocio.nombre;

  useEffect(() => {
    if (nombre) document.title = `Catálogo de ${nombre}`;
  }, [nombre]);

  const elegir = (nuevas: string[]) => {
    setParams(nuevas.length > 0 ? { categorias: nuevas.join(',') } : {}, { replace: true });
  };

  return (
    <div className="min-h-dvh bg-surface text-ink">
      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6">
        {catalogo.isPending && (
          <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando catálogo…</p>
        )}
        {catalogo.isError && (
          <Aviso tipo="error" className="mt-8">
            {catalogo.error.message}
          </Aviso>
        )}
        {catalogo.data && (
          <>
            <header className="flex flex-col gap-2 border-b-4 border-brand pb-4">
              <p className="text-etiqueta text-brand-ink">Catálogo</p>
              <h1 className="text-titulo-1">{catalogo.data.negocio.nombre}</h1>
              {catalogo.data.negocio.telefono && (
                <p className="flex items-center gap-2 text-cuerpo">
                  <Phone size={18} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
                  <a
                    href={`tel:${catalogo.data.negocio.telefono.replace(/[^\d+]/g, '')}`}
                    className="underline underline-offset-4"
                  >
                    {catalogo.data.negocio.telefono}
                  </a>
                </p>
              )}
              {catalogo.data.negocio.direccion && (
                <p className="flex items-center gap-2 text-cuerpo text-ink-muted">
                  <MapPin size={18} strokeWidth={1.75} aria-hidden />
                  {catalogo.data.negocio.direccion}
                </p>
              )}
            </header>

            {catalogo.data.categorias.length === 0 ? (
              <p className="py-8 text-center text-cuerpo text-ink-muted">
                Este catálogo todavía no tiene productos.
              </p>
            ) : (
              <>
                {catalogo.data.categorias.length > 1 && (
                  <nav aria-label="Categorías" className="flex flex-wrap gap-2">
                    <Chip
                      activo={elegidas.length === 0}
                      onClick={() => {
                        elegir([]);
                      }}
                    >
                      Todas
                    </Chip>
                    {catalogo.data.categorias.map((categoria) => {
                      const clave = claveCategoria(categoria);
                      const activa = elegidas.includes(clave);
                      return (
                        <Chip
                          key={clave}
                          activo={activa}
                          onClick={() => {
                            elegir(
                              activa ? elegidas.filter((c) => c !== clave) : [...elegidas, clave],
                            );
                          }}
                        >
                          {categoria.nombre}
                        </Chip>
                      );
                    })}
                  </nav>
                )}
                <CatalogoVista categorias={filtrarCategorias(catalogo.data.categorias, elegidas)} />
              </>
            )}
          </>
        )}
        <footer className="mt-4 flex items-center justify-center gap-2 text-sm text-ink-muted">
          <CuadreSimbolo size={16} />
          Hecho con Cuadre
        </footer>
      </main>
    </div>
  );
}
