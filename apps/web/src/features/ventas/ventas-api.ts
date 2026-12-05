import type {
  AnularVenta,
  CrearVentaInput,
  ListaVentas,
  MetodoPago,
  VentaDatos,
} from '@cuadre/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';

export interface FiltrosVentas {
  desde: string;
  hasta: string;
  metodo?: MetodoPago;
}

const CLAVES = {
  ventas: ['ventas'] as const,
  lista: (f: FiltrosVentas) => ['ventas', 'lista', f] as const,
  detalle: (id: string) => ['ventas', 'detalle', id] as const,
};

export function useVentas(filtros: FiltrosVentas, habilitado = true) {
  return useQuery({
    queryKey: CLAVES.lista(filtros),
    enabled: habilitado,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ desde: filtros.desde, hasta: filtros.hasta });
      if (filtros.metodo) params.set('metodo', filtros.metodo);
      return api<ListaVentas>(`/ventas?${params.toString()}`, { signal });
    },
  });
}

export function useVenta(id: string) {
  return useQuery({
    queryKey: CLAVES.detalle(id),
    queryFn: ({ signal }) => api<VentaDatos>(`/ventas/${encodeURIComponent(id)}`, { signal }),
  });
}

/** Tras vender o anular cambian las existencias (y el fiado): se refresca lo afectado. */
function useAlCambiarVenta() {
  const queryClient = useQueryClient();
  return (venta: VentaDatos) => {
    queryClient.setQueryData(CLAVES.detalle(venta.id), venta);
    // Solo las listas: el detalle ya quedó con la respuesta.
    void queryClient.invalidateQueries({ queryKey: [...CLAVES.ventas, 'lista'] });
    void queryClient.invalidateQueries({ queryKey: ['productos'] });
    // Una venta fiada (o su anulación) cambia el saldo del cliente.
    if (venta.cliente) void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    // El resumen de la caja abierta cambia con cada venta o anulación.
    void queryClient.invalidateQueries({ queryKey: ['caja', 'actual'] });
  };
}

export function useCrearVenta() {
  const alCambiar = useAlCambiarVenta();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearVentaInput) =>
      api<VentaDatos>('/ventas', { method: 'POST', body: datos }),
    onSuccess: alCambiar,
    // Si la cerraron mientras se cobraba, que aparezca el aviso de caja cerrada.
    onError: () => queryClient.invalidateQueries({ queryKey: ['caja', 'actual'] }),
  });
}

export function useAnularVenta(id: string) {
  const alCambiar = useAlCambiarVenta();
  return useMutation({
    mutationFn: (datos: AnularVenta) =>
      api<VentaDatos>(`/ventas/${encodeURIComponent(id)}/anular`, { method: 'POST', body: datos }),
    onSuccess: alCambiar,
  });
}
