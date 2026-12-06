import { zodResolver } from '@hookform/resolvers/zod';
import { crearVendedorSchema, formatCedula, formatTelefono, type Vendedor } from '@cuadre/shared';
import { ChevronRight, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { Aviso, Badge, Button, Encabezado, Input, Sheet, Switch } from '../../components/ui';
import {
  useActualizarVendedor,
  useCrearVendedor,
  useRangosComision,
  useVendedores,
} from './vendedores-api';

const formSchema = crearVendedorSchema.extend({ activo: z.boolean() });
type Valores = z.input<typeof formSchema>;
type Datos = z.output<typeof formSchema>;
/** Agregar (sin `vendedor`) o editar un vendedor. */
function VendedorSheet({
  open,
  vendedor,
  onClose,
  onGuardado,
}: {
  open: boolean;
  vendedor: Vendedor | null;
  onClose: () => void;
  onGuardado: (mensaje: string) => void;
}) {
  const crear = useCrearVendedor();
  const actualizar = useActualizarVendedor();
  const mutacion = vendedor ? actualizar : crear;
  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<Valores, unknown, Datos>({
    resolver: zodResolver(formSchema),
    values: vendedor
      ? {
          nombre: vendedor.nombre,
          cedula: vendedor.cedula ? formatCedula(vendedor.cedula) : '',
          telefono: vendedor.telefono ? formatTelefono(vendedor.telefono) : '',
          direccion: vendedor.direccion ?? '',
          activo: vendedor.activo,
        }
      : { nombre: '', cedula: '', telefono: '', direccion: '', activo: true },
  });

  const cerrar = () => {
    reset();
    crear.reset();
    actualizar.reset();
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={cerrar}
      title={vendedor ? `Editar a ${vendedor.nombre}` : 'Agregar vendedor'}
      footer={
        <Button type="submit" form="vendedor" block disabled={mutacion.isPending}>
          {mutacion.isPending ? 'Guardando…' : vendedor ? 'Guardar cambios' : 'Agregar vendedor'}
        </Button>
      }
    >
      <form
        id="vendedor"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          void handleSubmit(({ activo, ...ficha }) => {
            const datos = {
              nombre: ficha.nombre,
              cedula: ficha.cedula ?? null,
              telefono: ficha.telefono ?? null,
              direccion: ficha.direccion ?? null,
            };
            if (vendedor) {
              actualizar.mutate(
                { id: vendedor.id, ...datos, activo },
                {
                  onSuccess: (v) => {
                    cerrar();
                    onGuardado(
                      v.activo
                        ? `Guardamos los cambios de ${v.nombre}.`
                        : `Desactivamos a ${v.nombre}: ya no sale al vender.`,
                    );
                  },
                },
              );
            } else {
              crear.mutate(datos, {
                onSuccess: (v) => {
                  cerrar();
                  onGuardado(`Agregamos a ${v.nombre}. Ya puedes elegirlo al vender.`);
                },
              });
            }
          })(e);
        }}
      >
        <Input
          label="Nombre"
          autoComplete="off"
          error={errors.nombre?.message}
          {...register('nombre')}
        />
        <Input
          label="Cédula (opcional)"
          inputMode="numeric"
          autoComplete="off"
          placeholder="001-1234567-8"
          error={errors.cedula?.message}
          {...register('cedula')}
        />
        <Input
          label="Teléfono (opcional)"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder="809-555-0123"
          error={errors.telefono?.message}
          {...register('telefono')}
        />
        <Input
          label="Dirección (opcional)"
          autoComplete="off"
          error={errors.direccion?.message}
          {...register('direccion')}
        />
        <p className="text-sm text-ink-muted">
          La comisión se calcula con los rangos de Ajustes → Comisión por rangos de venta.
        </p>
        {vendedor && (
          <Controller
            control={control}
            name="activo"
            render={({ field }) => (
              <Switch
                label="Atiende en la tienda"
                hint="Si lo apagas, ya no sale para elegir al vender. Sus ventas siguen en los reportes."
                checked={field.value}
                onChange={field.onChange}
              />
            )}
          />
        )}
        {mutacion.isError && <Aviso tipo="error">{mutacion.error.message}</Aviso>}
      </form>
    </Sheet>
  );
}

/** Ajustes → Vendedores. Solo el dueño. */
export function VendedoresPage() {
  const vendedores = useVendedores();
  const rangos = useRangosComision();
  const [agregando, setAgregando] = useState(false);
  const [editando, setEditando] = useState<Vendedor | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <Encabezado
        titulo="Vendedores"
        volverA="/ajustes"
        volverLabel="Volver a Ajustes"
        accion={
          <Button
            onClick={() => {
              setAviso(null);
              setAgregando(true);
            }}
          >
            <UserPlus size={20} strokeWidth={1.75} aria-hidden />
            Agregar
          </Button>
        }
      />
      <p className="text-cuerpo text-ink-muted">
        Quienes atienden a los clientes. Al cobrar eliges quién atendió, y en Reportes ves lo que
        vendió cada uno y su comisión. No necesitan cuenta para entrar a Cuadre.
      </p>

      {rangos.data?.length === 0 && (
        <Aviso tipo="exito">
          Todavía no tienes rangos de comisión: sin ellos, Reportes no calcula comisiones.{' '}
          <Link to="/ajustes/comisiones" className="font-semibold underline">
            Poner los rangos
          </Link>
        </Aviso>
      )}
      {aviso && <Aviso tipo="exito">{aviso}</Aviso>}

      {vendedores.isError ? (
        <Aviso tipo="error">{vendedores.error.message}</Aviso>
      ) : vendedores.isPending ? (
        <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando vendedores…</p>
      ) : vendedores.data.length === 0 ? (
        <p className="rounded-lg border border-line bg-surface-raised px-4 py-6 text-center text-cuerpo text-ink-muted shadow-card">
          Todavía no tienes vendedores. Mientras no agregues ninguno, las ventas se registran sin
          vendedor.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised shadow-card">
          {vendedores.data.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => {
                  setAviso(null);
                  setEditando(v);
                }}
                className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-sunken"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-cuerpo font-semibold">{v.nombre}</span>
                  <span className="text-sm text-ink-muted tabular">
                    {[
                      v.cedula ? `Cédula ${formatCedula(v.cedula)}` : null,
                      v.telefono ? formatTelefono(v.telefono) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Sin cédula ni teléfono'}
                  </span>
                </span>
                {!v.activo && <Badge variant="vencido">Desactivado</Badge>}
                <ChevronRight
                  size={20}
                  strokeWidth={1.75}
                  aria-hidden
                  className="shrink-0 text-ink-muted"
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      <VendedorSheet
        open={agregando || editando !== null}
        vendedor={editando}
        onClose={() => {
          setAgregando(false);
          setEditando(null);
        }}
        onGuardado={setAviso}
      />
    </div>
  );
}
