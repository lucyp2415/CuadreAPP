import { zodResolver } from '@hookform/resolvers/zod';
import {
  type ActualizarNegocio,
  type ActualizarNegocioInput,
  actualizarNegocioSchema,
  type NegocioDatos,
} from '@cuadre/shared';
import {
  BadgePercent,
  ChartNoAxesColumnIncreasing,
  ChevronRight,
  LogOut,
  Moon,
  Sun,
  Tags,
  Users,
} from 'lucide-react';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { Aviso, Button, Input, Switch, Tarjeta } from '../../components/ui';
import { cn } from '../../lib/cn';
import { type Tema, useTema } from '../../lib/theme';
import { NOMBRE_ROL, useCerrarSesion } from '../auth/cerrar-sesion';
import { useSesion } from '../auth/sesion';
import { useActualizarNegocio, useNegocio } from '../negocio/negocio-api';

function valoresDe(negocio: NegocioDatos): ActualizarNegocioInput {
  return {
    nombre: negocio.nombre,
    rnc: negocio.rnc ?? '',
    telefono: negocio.telefono ?? '',
    direccion: negocio.direccion ?? '',
    preciosIncluyenItbis: negocio.preciosIncluyenItbis,
    permitirVentaSinStock: negocio.permitirVentaSinStock,
    diasCambio: negocio.diasCambio,
    usaFiado: negocio.usaFiado,
  };
}

function FormularioNegocio({
  negocio,
  puedeEditar,
}: {
  negocio: NegocioDatos;
  puedeEditar: boolean;
}) {
  const mutation = useActualizarNegocio();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ActualizarNegocioInput, unknown, ActualizarNegocio>({
    resolver: zodResolver(actualizarNegocioSchema),
    defaultValues: valoresDe(negocio),
  });

  // Si los datos cambian desde la API (otra pestaña, otro dispositivo), el formulario los toma.
  useEffect(() => {
    reset(valoresDe(negocio));
  }, [negocio, reset]);

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        void handleSubmit((datos) => {
          mutation.mutate(datos);
        })(e);
      }}
    >
      {!puedeEditar && (
        <Aviso tipo="exito">Solo el dueño del negocio puede cambiar estos datos.</Aviso>
      )}
      <fieldset disabled={!puedeEditar} className="flex flex-col gap-6">
        <Tarjeta titulo="Datos del negocio">
          <p className="-mt-2 text-sm text-ink-muted">Aparecen en el ticket de cada venta.</p>
          <Input
            label="Nombre del negocio"
            autoComplete="organization"
            error={errors.nombre?.message}
            {...register('nombre')}
          />
          <Input
            label="RNC o cédula"
            inputMode="numeric"
            hint="Opcional. 9 dígitos el RNC, 11 la cédula."
            error={errors.rnc?.message}
            {...register('rnc')}
          />
          <Input
            label="Teléfono"
            type="tel"
            autoComplete="tel"
            hint="Opcional."
            error={errors.telefono?.message}
            {...register('telefono')}
          />
          <Input
            label="Dirección"
            autoComplete="street-address"
            hint="Opcional."
            error={errors.direccion?.message}
            {...register('direccion')}
          />
        </Tarjeta>

        <Tarjeta titulo="Precios e inventario">
          <Controller
            control={control}
            name="preciosIncluyenItbis"
            render={({ field }) => (
              <Switch
                label="Mis precios ya incluyen ITBIS"
                hint="Si dices que no, el ITBIS se suma al precio al cobrar."
                checked={field.value ?? true}
                onChange={field.onChange}
                disabled={!puedeEditar}
              />
            )}
          />
          <Controller
            control={control}
            name="permitirVentaSinStock"
            render={({ field }) => (
              <Switch
                label="Vender aunque no haya existencias"
                hint="El producto se marca como Agotado, pero puedes venderlo."
                checked={field.value ?? true}
                onChange={field.onChange}
                disabled={!puedeEditar}
              />
            )}
          />
        </Tarjeta>

        <Tarjeta titulo="Ventas">
          <Input
            label="Días para cambios"
            type="number"
            inputMode="numeric"
            min={0}
            max={365}
            hint="El ticket dice hasta qué fecha se puede cambiar lo comprado. Pon 0 para no mostrarlo."
            error={errors.diasCambio?.message}
            {...register('diasCambio', { valueAsNumber: true })}
          />
          <Controller
            control={control}
            name="usaFiado"
            render={({ field }) => (
              <Switch
                label="Vender fiado"
                hint="Apagado, el fiado y los abonos no aparecen en la app."
                checked={field.value ?? true}
                onChange={field.onChange}
                disabled={!puedeEditar}
              />
            )}
          />
        </Tarjeta>
      </fieldset>

      {mutation.isError && <Aviso tipo="error">{mutation.error.message}</Aviso>}
      {mutation.isSuccess && !isDirty && (
        <Aviso tipo="exito">Guardamos los datos de tu negocio.</Aviso>
      )}
      {puedeEditar && (
        <Button type="submit" block disabled={!isDirty || mutation.isPending}>
          {mutation.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      )}
    </form>
  );
}

const TEMAS: { valor: Tema; label: string; icon: typeof Sun }[] = [
  { valor: 'claro', label: 'Claro', icon: Sun },
  { valor: 'oscuro', label: 'Oscuro', icon: Moon },
];

function SelectorTema() {
  const tema = useTema((s) => s.tema);
  const setTema = useTema((s) => s.setTema);
  return (
    <div role="radiogroup" aria-label="Tema" className="grid grid-cols-2 gap-3">
      {TEMAS.map(({ valor, label, icon: Icono }) => (
        <button
          key={valor}
          type="button"
          role="radio"
          aria-checked={tema === valor}
          onClick={() => {
            setTema(valor);
          }}
          className={cn(
            'flex h-12 items-center justify-center gap-2 rounded-md border text-base font-semibold transition',
            tema === valor
              ? 'border-brand bg-brand-soft text-brand-ink'
              : 'border-line-strong text-ink hover:bg-surface-sunken',
          )}
        >
          <Icono size={20} strokeWidth={1.75} aria-hidden />
          {label}
        </button>
      ))}
    </div>
  );
}

/** Pantalla 12 (sección 6): datos del negocio, ITBIS, tema y cerrar sesión. */
export function AjustesPage() {
  const usuario = useSesion((s) => s.usuario);
  const negocio = useNegocio();
  const { saliendo, cerrar } = useCerrarSesion();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-titulo-1">Ajustes</h1>

      {negocio.data ? (
        <FormularioNegocio negocio={negocio.data} puedeEditar={usuario?.rol === 'DUENO'} />
      ) : negocio.isError ? (
        <Aviso tipo="error">{negocio.error.message}</Aviso>
      ) : null}

      {usuario?.rol === 'DUENO' && (
        <Link
          to="/inventario/categorias"
          state={{ desde: 'ajustes' }}
          className="flex min-h-16 items-center gap-4 rounded-lg border border-line bg-surface-raised px-4 py-3 shadow-card hover:bg-surface-sunken"
        >
          <Tags size={24} strokeWidth={1.75} aria-hidden className="text-brand" />
          <span className="flex flex-1 flex-col">
            <span className="text-cuerpo font-semibold">Categorías de productos</span>
            <span className="text-sm text-ink-muted">Crea, renombra o borra las categorías</span>
          </span>
          <ChevronRight size={20} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
        </Link>
      )}

      {usuario?.rol === 'DUENO' && (
        <Link
          to="/ajustes/usuarios"
          className="flex min-h-16 items-center gap-4 rounded-lg border border-line bg-surface-raised px-4 py-3 shadow-card hover:bg-surface-sunken"
        >
          <Users size={24} strokeWidth={1.75} aria-hidden className="text-brand" />
          <span className="flex flex-1 flex-col">
            <span className="text-cuerpo font-semibold">Usuarios</span>
            <span className="text-sm text-ink-muted">Agrega vendedores y cambia sus accesos</span>
          </span>
          <ChevronRight size={20} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
        </Link>
      )}
      {usuario?.rol === 'DUENO' && (
        <Link
          to="/ajustes/vendedores"
          className="flex min-h-16 items-center gap-4 rounded-lg border border-line bg-surface-raised px-4 py-3 shadow-card hover:bg-surface-sunken"
        >
          <BadgePercent size={24} strokeWidth={1.75} aria-hidden className="text-brand" />
          <span className="flex flex-1 flex-col">
            <span className="text-cuerpo font-semibold">Vendedores</span>
            <span className="text-sm text-ink-muted">
              Quién atiende en la tienda: nombre, cédula y teléfono
            </span>
          </span>
          <ChevronRight size={20} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
        </Link>
      )}
      {usuario?.rol === 'DUENO' && (
        <Link
          to="/ajustes/comisiones"
          className="flex min-h-16 items-center gap-4 rounded-lg border border-line bg-surface-raised px-4 py-3 shadow-card hover:bg-surface-sunken"
        >
          <ChartNoAxesColumnIncreasing
            size={24}
            strokeWidth={1.75}
            aria-hidden
            className="text-brand"
          />
          <span className="flex flex-1 flex-col">
            <span className="text-cuerpo font-semibold">Comisión por rangos de venta</span>
            <span className="text-sm text-ink-muted">
              El % según cuánto vende cada vendedora en el mes
            </span>
          </span>
          <ChevronRight size={20} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
        </Link>
      )}

      <Tarjeta titulo="Apariencia">
        <SelectorTema />
      </Tarjeta>

      {usuario && (
        <Tarjeta titulo="Tu cuenta">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-cuerpo">
            <dt className="text-ink-muted">Nombre</dt>
            <dd>{usuario.nombre}</dd>
            <dt className="text-ink-muted">Correo</dt>
            <dd className="break-all">{usuario.email}</dd>
            <dt className="text-ink-muted">Rol</dt>
            <dd>{NOMBRE_ROL[usuario.rol]}</dd>
          </dl>
          <Button variant="secondary" block disabled={saliendo} onClick={cerrar}>
            <LogOut size={20} strokeWidth={1.75} aria-hidden />
            {saliendo ? 'Cerrando sesión…' : 'Cerrar sesión / cambiar usuario'}
          </Button>
        </Tarjeta>
      )}
    </div>
  );
}
