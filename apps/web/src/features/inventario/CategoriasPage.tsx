import { zodResolver } from '@hookform/resolvers/zod';
import {
  type CategoriaDatos,
  type CategoriaEntrada,
  type CategoriaInput,
  categoriaSchema,
} from '@cuadre/shared';
import { Pencil, Tags, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation } from 'react-router';
import {
  Aviso,
  Button,
  Dialogo,
  EmptyState,
  Encabezado,
  Input,
  Sheet,
  Tarjeta,
} from '../../components/ui';
import {
  useCategorias,
  useCrearCategoria,
  useEliminarCategoria,
  useRenombrarCategoria,
} from './inventario-api';

function NuevaCategoria({ onCreada }: { onCreada: (nombre: string) => void }) {
  const crear = useCrearCategoria();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CategoriaInput, unknown, CategoriaEntrada>({
    resolver: zodResolver(categoriaSchema),
    defaultValues: { nombre: '' },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        void handleSubmit((datos) => {
          crear.mutate(datos, {
            onSuccess: (categoria) => {
              reset();
              onCreada(categoria.nombre);
            },
          });
        })(e);
      }}
    >
      <Input
        label="Nombre de la categoría"
        placeholder="Ej.: Bebidas"
        error={errors.nombre?.message ?? crear.error?.message}
        {...register('nombre')}
      />
      <Button type="submit" disabled={crear.isPending}>
        {crear.isPending ? 'Agregando…' : 'Agregar categoría'}
      </Button>
    </form>
  );
}

function RenombrarSheet({
  categoria,
  onClose,
  onListo,
}: {
  categoria: CategoriaDatos | null;
  onClose: () => void;
  onListo: (mensaje: string) => void;
}) {
  const renombrar = useRenombrarCategoria();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CategoriaInput, unknown, CategoriaEntrada>({
    resolver: zodResolver(categoriaSchema),
    values: { nombre: categoria?.nombre ?? '' },
  });

  const cerrar = () => {
    renombrar.reset();
    onClose();
  };

  return (
    <Sheet
      open={categoria !== null}
      onClose={cerrar}
      title="Cambiar nombre"
      footer={
        <Button type="submit" form="renombrar-categoria" block disabled={renombrar.isPending}>
          {renombrar.isPending ? 'Guardando…' : 'Guardar nombre'}
        </Button>
      }
    >
      <form
        id="renombrar-categoria"
        noValidate
        onSubmit={(e) => {
          void handleSubmit((datos) => {
            if (!categoria) return;
            renombrar.mutate(
              { id: categoria.id, ...datos },
              {
                onSuccess: (nueva) => {
                  cerrar();
                  onListo(`La categoría ahora se llama “${nueva.nombre}”.`);
                },
              },
            );
          })(e);
        }}
      >
        <Input
          label="Nombre de la categoría"
          error={errors.nombre?.message ?? renombrar.error?.message}
          {...register('nombre')}
        />
      </form>
    </Sheet>
  );
}

/** Crear, renombrar y borrar categorías de productos. Solo el dueño. */
export function CategoriasPage() {
  const desdeAjustes = (useLocation().state as { desde?: string } | null)?.desde === 'ajustes';
  const categorias = useCategorias();
  const eliminar = useEliminarCategoria();
  const [aviso, setAviso] = useState<string | null>(null);
  const [renombrando, setRenombrando] = useState<CategoriaDatos | null>(null);
  const [borrando, setBorrando] = useState<CategoriaDatos | null>(null);

  return (
    <div className="flex flex-col gap-6">
      {/* Se llega desde Inventario o desde Ajustes: vuelve a donde estaba. */}
      {desdeAjustes ? (
        <Encabezado titulo="Categorías" volverA="/ajustes" volverLabel="Volver a Ajustes" />
      ) : (
        <Encabezado titulo="Categorías" volverA="/inventario" volverLabel="Volver a Inventario" />
      )}
      <p className="-mt-3 text-cuerpo text-ink-muted">
        Agrupan tus productos para encontrarlos rápido al vender.
      </p>

      {aviso && <Aviso tipo="exito">{aviso}</Aviso>}

      <Tarjeta titulo="Nueva categoría">
        <NuevaCategoria
          onCreada={(nombre) => {
            setAviso(`Agregamos la categoría “${nombre}”.`);
          }}
        />
      </Tarjeta>

      {categorias.isError ? (
        <Aviso tipo="error">{categorias.error.message}</Aviso>
      ) : categorias.data?.length === 0 ? (
        <EmptyState icon={Tags} titulo="Todavía no tienes categorías">
          Por ejemplo: Bebidas, Víveres, Limpieza.
        </EmptyState>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised shadow-card">
          {categorias.data?.map((c) => (
            <li key={c.id} className="flex min-h-16 items-center gap-2 py-2 pr-2 pl-4">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-cuerpo font-semibold">{c.nombre}</span>
                <span className="text-sm text-ink-muted tabular">
                  {c.productos === 1 ? '1 producto' : `${String(c.productos)} productos`}
                </span>
              </span>
              <button
                type="button"
                aria-label={`Cambiar nombre de ${c.nombre}`}
                onClick={() => {
                  setAviso(null);
                  setRenombrando(c);
                }}
                className="flex h-12 w-12 items-center justify-center rounded-md text-ink hover:bg-surface-sunken"
              >
                <Pencil size={20} strokeWidth={1.75} aria-hidden />
              </button>
              <button
                type="button"
                aria-label={`Borrar ${c.nombre}`}
                onClick={() => {
                  setAviso(null);
                  setBorrando(c);
                }}
                className="flex h-12 w-12 items-center justify-center rounded-md text-danger hover:bg-danger-soft"
              >
                <Trash2 size={20} strokeWidth={1.75} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <RenombrarSheet
        categoria={renombrando}
        onClose={() => {
          setRenombrando(null);
        }}
        onListo={setAviso}
      />

      <Dialogo
        open={borrando !== null}
        titulo={`¿Borrar ${borrando?.nombre ?? ''}?`}
        confirmar="Borrar categoría"
        peligro
        ocupado={eliminar.isPending}
        onCerrar={() => {
          eliminar.reset();
          setBorrando(null);
        }}
        onConfirmar={() => {
          if (!borrando) return;
          eliminar.mutate(borrando.id, {
            onSuccess: () => {
              setAviso(`Borramos la categoría “${borrando.nombre}”.`);
              setBorrando(null);
            },
          });
        }}
      >
        {!borrando || borrando.productos === 0
          ? 'No tiene productos.'
          : borrando.productos === 1
            ? 'Su producto no se borra: queda sin categoría.'
            : `Sus ${String(borrando.productos)} productos no se borran: quedan sin categoría.`}
        {eliminar.isError && (
          <Aviso tipo="error" className="mt-3">
            {eliminar.error.message}
          </Aviso>
        )}
      </Dialogo>
    </div>
  );
}
