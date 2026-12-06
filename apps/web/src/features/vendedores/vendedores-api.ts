import type {
  ActualizarVendedor,
  CrearVendedor,
  GuardarRangosComision,
  RangoComision,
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

const CLAVE_RANGOS = ['comisiones', 'rangos'] as const;

/** Tabla de comisión por rangos (solo el dueño). Vacía = cada vendedor usa su % fijo. */
export function useRangosComision(activo = true) {
  return useQuery({
    queryKey: CLAVE_RANGOS,
    queryFn: ({ signal }) => api<RangoComision[]>('/comisiones/rangos', { signal }),
    enabled: activo,
  });
}

export function useGuardarRangosComision() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: GuardarRangosComision) =>
      api<RangoComision[]>('/comisiones/rangos', { method: 'PUT', body: datos }),
    onSuccess: async (rangos) => {
      queryClient.setQueryData(CLAVE_RANGOS, rangos);
      // El reporte por vendedor cambia de cálculo.
      await queryClient.invalidateQueries({ queryKey: ['reportes', 'vendedores'] });
    },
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
