import { zodResolver } from '@hookform/resolvers/zod';
import { type Registro, type RegistroInput, PASSWORD_MIN, registroSchema } from '@cuadre/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { Aviso, Button, Input } from '../../components/ui';
import { ErrorApi } from '../../lib/api';
import { registrar } from './auth-api';
import { PantallaAuth } from './PantallaAuth';

export function RegistroPage() {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegistroInput, unknown, Registro>({ resolver: zodResolver(registroSchema) });

  // Al registrarse, `SoloSinSesion` lleva a Inicio.
  const mutation = useMutation({
    mutationFn: registrar,
    onError: (error) => {
      if (error instanceof ErrorApi && error.code === 'EMAIL_EN_USO') {
        setError('email', { message: error.message }, { shouldFocus: true });
      }
    },
  });
  const errorGeneral =
    mutation.error &&
    !(mutation.error instanceof ErrorApi && mutation.error.code === 'EMAIL_EN_USO')
      ? mutation.error.message
      : null;

  return (
    <PantallaAuth titulo="Crea tu negocio" subtitulo="Empieza a cuadrar en un minuto.">
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          void handleSubmit((datos) => {
            mutation.mutate(datos);
          })(e);
        }}
      >
        <Input
          label="Nombre del negocio"
          placeholder="Ej.: Colmado Doña Rosa"
          autoComplete="organization"
          error={errors.nombreNegocio?.message}
          {...register('nombreNegocio')}
        />
        <Input
          label="Tu nombre"
          autoComplete="name"
          error={errors.nombre?.message}
          {...register('nombre')}
        />
        <Input
          label="Correo"
          type="email"
          inputMode="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <Input
          label="Contraseña"
          type="password"
          autoComplete="new-password"
          hint={`Al menos ${String(PASSWORD_MIN)} caracteres.`}
          error={errors.password?.message}
          {...register('password')}
        />
        {errorGeneral && <Aviso tipo="error">{errorGeneral}</Aviso>}
        <Button type="submit" block disabled={mutation.isPending}>
          {mutation.isPending ? 'Creando tu negocio…' : 'Crear mi negocio'}
        </Button>
      </form>
      <p className="text-center text-cuerpo text-ink-muted">
        ¿Ya tienes cuenta?{' '}
        <Link to="/entrar" className="font-semibold text-brand-ink underline underline-offset-4">
          Entra aquí
        </Link>
      </p>
    </PantallaAuth>
  );
}
