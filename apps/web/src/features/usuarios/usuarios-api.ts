import type { ActualizarUsuario, CrearUsuario, UsuarioNegocio } from '@cuadre/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useSesion } from '../auth/sesion';

const CLAVE_USUARIOS = ['usuarios'] as const;

export function useUsuarios() {
  return useQuery({
    queryKey: CLAVE_USUARIOS,
    queryFn: ({ signal }) => api<UsuarioNegocio[]>('/usuarios', { signal }),
  });
}

export function useCrearUsuario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearUsuario) =>
      api<UsuarioNegocio>('/usuarios', { method: 'POST', body: datos }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE_USUARIOS }),
  });
}

export function useActualizarUsuario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...datos }: ActualizarUsuario & { id: string }) =>
      api<UsuarioNegocio>(`/usuarios/${encodeURIComponent(id)}`, { method: 'PATCH', body: datos }),
    onSuccess: (usuario) => {
      void queryClient.invalidateQueries({ queryKey: CLAVE_USUARIOS });
      // Si el dueño se cambió su propio nombre o correo, la sesión lo refleja.
      const sesion = useSesion.getState();
      if (sesion.usuario?.id === usuario.id) {
        const { id, nombre, email, rol } = usuario;
        useSesion.setState({ usuario: { id, nombre, email, rol } });
      }
    },
  });
}
