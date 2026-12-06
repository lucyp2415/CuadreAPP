import { zodResolver } from '@hookform/resolvers/zod';
import { type Login, type LoginInput, loginSchema } from '@cuadre/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { Aviso, Button, Input } from '../../components/ui';
import { entrar } from './auth-api';
import { PantallaAuth } from './PantallaAuth';

/** Al entrar, `SoloSinSesion` redirige a donde iba la persona (o a Inicio). */
export function LoginPage() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput, unknown, Login>({ resolver: zodResolver(loginSchema) });
  const mutation = useMutation({ mutationFn: entrar });

  return (
    <PantallaAuth titulo="Entra a tu negocio">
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
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        {mutation.error && <Aviso tipo="error">{mutation.error.message}</Aviso>}
        <Button type="submit" block disabled={mutation.isPending}>
          {mutation.isPending ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
      <p className="text-center text-cuerpo text-ink-muted">
        ¿No tienes cuenta?{' '}
        <Link to="/registro" className="font-semibold text-brand-ink underline underline-offset-4">
          Crea tu negocio
        </Link>
      </p>
    </PantallaAuth>
  );
}
