import type { ActualizarNegocio, NegocioDatos } from '@cuadre/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useSesion } from '../auth/sesion';

export const CLAVE_NEGOCIO = ['negocio'] as const;

/** Datos del negocio. Arranca con los que vinieron en la sesión y se refresca de la API. */
export function useNegocio() {
  const deSesion = useSesion((s) => s.negocio);
  return useQuery({
    queryKey: CLAVE_NEGOCIO,
    queryFn: ({ signal }) => api<NegocioDatos>('/negocio', { signal }),
    placeholderData: deSesion ?? undefined,
  });
}

/** ¿El negocio usa fiado? Mientras carga se toma el de la sesión; sin dato, sí. */
export function useUsaFiado(): boolean {
  return useNegocio().data?.usaFiado !== false;
}

export function useActualizarNegocio() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: ActualizarNegocio) =>
      api<NegocioDatos>('/negocio', { method: 'PATCH', body: datos }),
    onSuccess: (negocio) => {
      queryClient.setQueryData(CLAVE_NEGOCIO, negocio);
      useSesion.getState().actualizarNegocio(negocio);
    },
  });
}
