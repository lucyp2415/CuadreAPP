import { zodResolver } from '@hookform/resolvers/zod';
import {
  type ActualizarUsuario,
  actualizarUsuarioSchema,
  type CrearUsuario,
  type CrearUsuarioInput,
  crearUsuarioSchema,
  PASSWORD_MIN,
  type UsuarioNegocio,
} from '@cuadre/shared';
import { ChevronRight, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  Aviso,
  Badge,
  Button,
  Encabezado,
  Input,
  Opciones,
  Sheet,
  Switch,
} from '../../components/ui';
import { ErrorApi } from '../../lib/api';
import { encadenar } from '../../lib/zod';
import { useSesion } from '../auth/sesion';
import { useActualizarUsuario, useCrearUsuario, useUsuarios } from './usuarios-api';

const OPCIONES_ROL = [
  { valor: 'CAJERO', label: 'Cajero', detalle: 'Vende, registra gastos y abre o cierra la caja' },
  { valor: 'DUENO', label: 'Dueño', detalle: 'Puede hacer todo, también cambiar precios' },
];

const NOMBRE_ROL = { DUENO: 'Dueño', CAJERO: 'Cajero' } as const;

/** El correo repetido se muestra debajo del campo correo, no como error general. */
function errorDeCorreo(error: Error | null): string | undefined {
  return error instanceof ErrorApi && error.code === 'EMAIL_EN_USO' ? error.message : undefined;
}

function errorGeneral(error: Error | null): string | null {
  return error && !errorDeCorreo(error) ? error.message : null;
}

function NuevoUsuarioSheet({
  open,
  onClose,
  onCreado,
}: {
  open: boolean;
  onClose: () => void;
  onCreado: (mensaje: string) => void;
}) {
  const crear = useCrearUsuario();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CrearUsuarioInput, unknown, CrearUsuario>({
    resolver: zodResolver(crearUsuarioSchema),
    defaultValues: { nombre: '', email: '', password: '', rol: 'CAJERO' },
  });

  const cerrar = () => {
    reset();
    crear.reset();
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={cerrar}
      title="Agregar usuario"
      footer={
        <Button type="submit" form="nuevo-usuario" block disabled={crear.isPending}>
          {crear.isPending ? 'Agregando…' : 'Agregar usuario'}
        </Button>
      }
    >
      <form
        id="nuevo-usuario"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          void handleSubmit((datos) => {
            crear.mutate(datos, {
              onSuccess: (usuario) => {
                cerrar();
                onCreado(
                  `Agregamos a ${usuario.nombre}. Ya puede entrar con ${usuario.email} y la contraseña que pusiste.`,
                );
              },
            });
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
          label="Correo"
          type="email"
          inputMode="email"
          autoComplete="off"
          hint="Con este correo entra a Cuadre."
          error={errors.email?.message ?? errorDeCorreo(crear.error)}
          {...register('email')}
        />
        <Input
          label="Contraseña"
          type="password"
          autoComplete="new-password"
          hint={`Al menos ${String(PASSWORD_MIN)} caracteres. Dísela a esa persona en privado.`}
          error={errors.password?.message}
          {...register('password')}
        />
        <Opciones
          legend="Rol"
          opciones={OPCIONES_ROL}
          registro={register('rol')}
          error={errors.rol?.message}
        />
        {errorGeneral(crear.error) && <Aviso tipo="error">{errorGeneral(crear.error)}</Aviso>}
      </form>
    </Sheet>
  );
}

interface ValoresEditar {
  nombre: string;
  email: string;
  rol: 'DUENO' | 'CAJERO';
  activo: boolean;
  password: string;
}

/** Contraseña vacía = no cambiarla. */
const editarFormSchema = encadenar(
  z.object({
    nombre: z.string(),
    email: z.string(),
    rol: z.enum(['DUENO', 'CAJERO']),
    activo: z.boolean(),
    password: z.string().transform((v) => (v === '' ? undefined : v)),
  }),
  actualizarUsuarioSchema,
);

function EditarUsuarioSheet({
  usuario,
  esUnoMismo,
  onClose,
  onGuardado,
}: {
  usuario: UsuarioNegocio | null;
  esUnoMismo: boolean;
  onClose: () => void;
  onGuardado: (mensaje: string) => void;
}) {
  const actualizar = useActualizarUsuario();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<ValoresEditar, unknown, ActualizarUsuario>({
    resolver: zodResolver(editarFormSchema),
    values: usuario
      ? {
          nombre: usuario.nombre,
          email: usuario.email,
          rol: usuario.rol,
          activo: usuario.activo,
          password: '',
        }
      : undefined,
  });

  const cerrar = () => {
    actualizar.reset();
    onClose();
  };

  return (
    <Sheet
      open={usuario !== null}
      onClose={cerrar}
      title={esUnoMismo ? 'Tu usuario' : `Editar a ${usuario?.nombre ?? ''}`}
      footer={
        <Button type="submit" form="editar-usuario" block disabled={actualizar.isPending}>
          {actualizar.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      }
    >
      <form
        id="editar-usuario"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          void handleSubmit((datos) => {
            if (!usuario) return;
            // Uno mismo no cambia su rol ni su estado (la API también lo impide).
            const cambios = esUnoMismo ? { ...datos, rol: undefined, activo: undefined } : datos;
            actualizar.mutate(
              { id: usuario.id, ...cambios },
              {
                onSuccess: (guardado) => {
                  cerrar();
                  onGuardado(
                    datos.password
                      ? `Guardamos los cambios. ${guardado.nombre} tiene que entrar de nuevo con la contraseña nueva.`
                      : guardado.activo
                        ? `Guardamos los cambios de ${guardado.nombre}.`
                        : `Desactivamos a ${guardado.nombre}: ya no puede entrar.`,
                  );
                },
              },
            );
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
          label="Correo"
          type="email"
          inputMode="email"
          autoComplete="off"
          error={errors.email?.message ?? errorDeCorreo(actualizar.error)}
          {...register('email')}
        />
        <Opciones
          legend="Rol"
          opciones={OPCIONES_ROL}
          registro={register('rol')}
          disabled={esUnoMismo}
          hint={esUnoMismo ? 'No puedes quitarte el rol de dueño a ti mismo.' : undefined}
          error={errors.rol?.message}
        />
        <Controller
          control={control}
          name="activo"
          render={({ field }) => (
            <Switch
              label="Puede entrar a Cuadre"
              hint={
                esUnoMismo
                  ? 'No puedes desactivarte a ti mismo.'
                  : 'Si lo apagas, se cierra su sesión y no puede entrar.'
              }
              checked={field.value}
              onChange={field.onChange}
              disabled={esUnoMismo}
            />
          )}
        />
        <Input
          label="Contraseña nueva"
          type="password"
          autoComplete="new-password"
          hint="Déjala vacía para no cambiarla."
          error={errors.password?.message}
          {...register('password')}
        />
        {errorGeneral(actualizar.error) && (
          <Aviso tipo="error">{errorGeneral(actualizar.error)}</Aviso>
        )}
      </form>
    </Sheet>
  );
}

/** Ajustes → Usuarios (sección 6, pantalla 12). Solo el dueño. */
export function UsuariosPage() {
  const yo = useSesion((s) => s.usuario?.id);
  const usuarios = useUsuarios();
  const [agregando, setAgregando] = useState(false);
  const [editando, setEditando] = useState<UsuarioNegocio | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <Encabezado
        titulo="Usuarios"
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
        Las personas que usan Cuadre en tu negocio. Cada una entra con su correo.
      </p>

      {aviso && <Aviso tipo="exito">{aviso}</Aviso>}

      {usuarios.isError ? (
        <Aviso tipo="error">{usuarios.error.message}</Aviso>
      ) : usuarios.isPending ? (
        <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando usuarios…</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised shadow-card">
          {usuarios.data.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                onClick={() => {
                  setAviso(null);
                  setEditando(u);
                }}
                className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-sunken"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-cuerpo font-semibold">
                    {u.nombre}
                    {u.id === yo && <span className="font-normal text-ink-muted"> (tú)</span>}
                  </span>
                  <span className="truncate text-sm text-ink-muted">{u.email}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <Badge variant={u.rol === 'DUENO' ? 'pagado' : 'neutral'}>
                    {NOMBRE_ROL[u.rol]}
                  </Badge>
                  {!u.activo && <Badge variant="vencido">Desactivado</Badge>}
                </span>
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

      <NuevoUsuarioSheet
        open={agregando}
        onClose={() => {
          setAgregando(false);
        }}
        onCreado={setAviso}
      />
      <EditarUsuarioSheet
        usuario={editando}
        esUnoMismo={editando?.id === yo}
        onClose={() => {
          setEditando(null);
        }}
        onGuardado={setAviso}
      />
    </div>
  );
}
