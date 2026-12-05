import type {
  ActualizarVendedor,
  CrearVendedor,
  RangoReporte,
  ReporteVendedores,
  Vendedor,
} from '@cuadre/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';

const CLAVE_VENDEDORES = ['vendedores'] as const;

/** El dueño recibe todos (con comisión); el cajero, solo los activos. */
export function useVendedores() {
  return useQuery({
    queryKey: CLAVE_VENDEDORES,
    queryFn: ({ signal }) => api<Vendedor[]>('/vendedores', { signal }),
  });
}

export function useCrearVendedor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearVendedor) =>
      api<Vendedor>('/vendedores', { method: 'POST', body: datos }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE_VENDEDORES }),
  });
}

export function useActualizarVendedor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...datos }: ActualizarVendedor & { id: string }) =>
      api<Vendedor>(`/vendedores/${encodeURIComponent(id)}`, { method: 'PATCH', body: datos }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE_VENDEDORES }),
  });
}

/** Ventas y comisión por vendedor (solo el dueño). */
export function useReporteVendedores({ desde, hasta }: RangoReporte, activo = true) {
  return useQuery({
    queryKey: ['reportes', 'vendedores', desde, hasta],
    queryFn: ({ signal }) =>
      api<ReporteVendedores>(
        `/reportes/vendedores?desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`,
        { signal },
      ),
    enabled: activo,
  });
}
