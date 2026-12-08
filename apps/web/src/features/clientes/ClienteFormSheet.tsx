import { zodResolver } from '@hookform/resolvers/zod';
import {
  type ClienteDatos,
  type CrearCliente,
  type CrearClienteInput,
  crearClienteSchema,
  formatTelefono,
} from '@cuadre/shared';
import { Controller, useForm } from 'react-hook-form';
import { Aviso, Button, Input, Sheet } from '../../components/ui';
import { CampoCumpleanos } from './CampoCumpleanos';
import { useActualizarCliente, useCrearCliente } from './clientes-api';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Sin cliente, crea uno nuevo. */
  cliente?: ClienteDatos;
  /** Nombre ya escrito (p. ej. en el buscador del cobro). */
  nombreInicial?: string;
  onGuardado: (cliente: ClienteDatos) => void;
}

function valoresDe(cliente?: ClienteDatos, nombre = ''): CrearClienteInput {
  return {
    nombre: cliente?.nombre ?? nombre,
    apellido: cliente?.apellido ?? '',
    telefono: cliente?.telefono ? formatTelefono(cliente.telefono) : '',
    email: cliente?.email ?? '',
    direccion: cliente?.direccion ?? '',
    nota: cliente?.nota ?? '',
    cumpleanos: cliente?.cumpleanos ?? '',
  };
}

/**
 * Crear o editar un cliente: nombre (obligatorio), apellido, teléfono (recordatorios por
 * WhatsApp), correo (promociones), dirección y nota.
 */
export function ClienteFormSheet({ open, onClose, cliente, nombreInicial, onGuardado }: Props) {
  const crear = useCrearCliente();
  const actualizar = useActualizarCliente(cliente?.id ?? '');
  const mutacion = cliente ? actualizar : crear;
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CrearClienteInput, unknown, CrearCliente>({
    resolver: zodResolver(crearClienteSchema),
    values: valoresDe(cliente, nombreInicial),
  });

  const cerrar = () => {
    reset();
    mutacion.reset();
    onClose();
  };
  const idForm = cliente ? 'editar-cliente' : 'nuevo-cliente';

  return (
    <Sheet
      open={open}
      onClose={cerrar}
      title={cliente ? 'Editar cliente' : 'Nuevo cliente'}
      footer={
        <Button type="submit" form={idForm} block disabled={mutacion.isPending}>
          {mutacion.isPending ? 'Guardando…' : cliente ? 'Guardar cambios' : 'Agregar cliente'}
        </Button>
      }
    >
      <form
        id={idForm}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          void handleSubmit((datos) => {
            mutacion.mutate(datos, {
              onSuccess: (guardado) => {
                cerrar();
                onGuardado(guardado);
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
          label="Apellido (opcional)"
          autoComplete="off"
          error={errors.apellido?.message}
          {...register('apellido')}
        />
        <Input
          label="Teléfono (opcional)"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder="809-555-0123"
          hint="Para recordatorios por WhatsApp. Si es extranjero, escribe + y el código del país."
          error={errors.telefono?.message}
          {...register('telefono')}
        />
        <Input
          label="Correo (opcional)"
          type="email"
          inputMode="email"
          autoComplete="off"
          placeholder="cliente@correo.com"
          hint="Para enviarle promociones."
          error={errors.email?.message}
          {...register('email')}
        />
        <Input
          label="Dirección (opcional)"
          autoComplete="off"
          error={errors.direccion?.message}
          {...register('direccion')}
        />
        <Controller
          control={control}
          name="cumpleanos"
          render={({ field }) => (
            <CampoCumpleanos
              value={field.value ?? ''}
              onChange={field.onChange}
              error={errors.cumpleanos?.message}
            />
          )}
        />
        <Input
          label="Nota (opcional)"
          autoComplete="off"
          placeholder="Ej.: vive frente al colmado"
          error={errors.nota?.message}
          {...register('nota')}
        />
        {mutacion.isError && <Aviso tipo="error">{mutacion.error.message}</Aviso>}
      </form>
    </Sheet>
  );
}
