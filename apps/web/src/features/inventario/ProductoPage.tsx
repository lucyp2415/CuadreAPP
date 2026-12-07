import { PackageMinus, PackagePlus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Aviso, Badge, Button, Dialogo, Encabezado, Tarjeta } from '../../components/ui';
import { reducirFoto, urlFoto } from '../../lib/fotos';
import { AjusteStockSheet } from './AjusteStockSheet';
import { FotoProducto } from './FotoProducto';
import {
  useActualizarProducto,
  useDesactivarProducto,
  useProducto,
  useQuitarFoto,
  useSubirFoto,
} from './inventario-api';
import { productoEditarFormSchema, valoresDe } from './producto-form';
import { ProductoForm } from './ProductoForm';

/** Editar un producto: datos, existencias (con ajuste) y desactivar. Solo el dueño. */
export function ProductoPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const producto = useProducto(id);
  const actualizar = useActualizarProducto(id);
  const desactivar = useDesactivarProducto(id);
  const [ajustando, setAjustando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const subir = useSubirFoto(id);
  const quitar = useQuitarFoto(id);
  const [preparando, setPreparando] = useState(false);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);

  if (producto.isPending) {
    return <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando producto…</p>;
  }
  if (producto.isError) {
    return (
      <div className="flex flex-col gap-4">
        <Encabezado titulo="Producto" volverA="/inventario" volverLabel="Volver a Inventario" />
        <Aviso tipo="error">{producto.error.message}</Aviso>
      </div>
    );
  }

  const datos = producto.data;
  const agotado = datos.existencias <= 0;

  return (
    <div className="flex flex-col gap-6">
      <Encabezado titulo={datos.nombre} volverA="/inventario" volverLabel="Volver a Inventario" />

      {aviso && <Aviso tipo="exito">{aviso}</Aviso>}

      {!datos.activo && (
        <div className="flex flex-col gap-3 rounded-md border border-line-strong bg-surface-sunken p-4">
          <p className="text-cuerpo">
            Este producto está <strong>desactivado</strong>: no sale en la lista ni en ventas
            nuevas.
          </p>
          <Button
            variant="secondary"
            disabled={actualizar.isPending}
            onClick={() => {
              actualizar.mutate(
                { activo: true },
                {
                  onSuccess: () => {
                    setAviso('El producto está activo otra vez.');
                  },
                },
              );
            }}
          >
            Activar de nuevo
          </Button>
        </div>
      )}

      <Tarjeta titulo="Existencias">
        <div className="flex items-center justify-between gap-4">
          <p className="flex items-baseline gap-2">
            <span className="text-monto-xl tabular">{datos.existencias}</span>
            <span className="text-cuerpo text-ink-muted">
              {datos.existencias === 1 ? 'disponible' : 'disponibles'}
            </span>
          </p>
          {agotado && <Badge variant="vencido">Agotado</Badge>}
        </div>
        <Button
          variant="secondary"
          block
          onClick={() => {
            setAviso(null);
            setAjustando(true);
          }}
        >
          <PackagePlus size={20} strokeWidth={1.75} aria-hidden />
          Ajustar existencias
        </Button>
      </Tarjeta>

      <Tarjeta titulo="Foto">
        <FotoProducto
          nombre={datos.nombre}
          src={urlFoto(datos.imagenUrl)}
          ocupado={preparando || subir.isPending || quitar.isPending}
          textoOcupado={quitar.isPending ? 'Quitando foto…' : 'Subiendo foto…'}
          error={errorFoto ?? subir.error?.message ?? quitar.error?.message ?? null}
          onElegir={(archivo) => {
            setAviso(null);
            setErrorFoto(null);
            subir.reset();
            quitar.reset();
            setPreparando(true);
            reducirFoto(archivo)
              .then((foto) => {
                subir.mutate(foto, {
                  onSuccess: () => {
                    setAviso('Guardamos la foto del producto.');
                  },
                });
              })
              .catch((error: unknown) => {
                setErrorFoto(error instanceof Error ? error.message : 'No pudimos abrir esa foto.');
              })
              .finally(() => {
                setPreparando(false);
              });
          }}
          onQuitar={() => {
            setAviso(null);
            setErrorFoto(null);
            subir.reset();
            quitar.mutate(undefined, {
              onSuccess: () => {
                setAviso('Quitamos la foto del producto.');
              },
            });
          }}
        />
      </Tarjeta>

      <Tarjeta titulo="Datos del producto">
        <ProductoForm
          // Al guardar llega el producto nuevo: el formulario arranca de nuevo con esos valores.
          key={JSON.stringify(valoresDe(datos))}
          esquema={productoEditarFormSchema}
          valoresIniciales={valoresDe(datos)}
          conExistencias={false}
          textoGuardar="Guardar cambios"
          textoGuardando="Guardando…"
          guardando={actualizar.isPending}
          error={actualizar.error}
          onGuardar={(cambios) => {
            actualizar.mutate(cambios, {
              onSuccess: () => {
                setAviso('Guardamos los cambios del producto.');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              },
            });
          }}
        />
      </Tarjeta>

      {datos.activo && (
        <Tarjeta titulo="Ya no lo vendes">
          <p className="-mt-2 text-cuerpo text-ink-muted">
            Desactívalo para que no salga más. Las ventas que ya hiciste lo siguen mostrando.
          </p>
          <Button
            variant="danger"
            block
            onClick={() => {
              setConfirmando(true);
            }}
          >
            <PackageMinus size={20} strokeWidth={1.75} aria-hidden />
            Desactivar producto
          </Button>
        </Tarjeta>
      )}

      <AjusteStockSheet
        producto={datos}
        open={ajustando}
        onClose={() => {
          setAjustando(false);
        }}
        onAjustado={setAviso}
      />

      <Dialogo
        open={confirmando}
        titulo={`¿Desactivar ${datos.nombre}?`}
        confirmar="Desactivar"
        peligro
        ocupado={desactivar.isPending}
        onCerrar={() => {
          setConfirmando(false);
        }}
        onConfirmar={() => {
          desactivar.mutate(undefined, {
            onSuccess: () => {
              void navigate('/inventario', {
                state: {
                  aviso: `Desactivamos “${datos.nombre}”.`,
                  enlace: { to: `/inventario/${datos.id}`, texto: 'Deshacer' },
                },
              });
            },
          });
        }}
      >
        Ya no saldrá en el inventario ni al vender. Puedes activarlo de nuevo más adelante.
        {desactivar.isError && (
          <Aviso tipo="error" className="mt-3">
            {desactivar.error.message}
          </Aviso>
        )}
      </Dialogo>
    </div>
  );
}
