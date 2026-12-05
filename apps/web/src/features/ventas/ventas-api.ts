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

export function useVentas(filtros: FiltrosVentas) {
  return useQuery({
    queryKey: CLAVES.lista(filtros),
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

/** Tras vender o anular cambian las existencias: se refrescan productos y ventas. */
function useAlCambiarVenta() {
  const queryClient = useQueryClient();
  return (venta: VentaDatos) => {
    queryClient.setQueryData(CLAVES.detalle(venta.id), venta);
    // Solo las listas: el detalle ya quedó con la respuesta.
    void queryClient.invalidateQueries({ queryKey: [...CLAVES.ventas, 'lista'] });
    void queryClient.invalidateQueries({ queryKey: ['productos'] });
  };
}

export function useCrearVenta() {
  const alCambiar = useAlCambiarVenta();
  return useMutation({
    mutationFn: (datos: CrearVentaInput) =>
      api<VentaDatos>('/ventas', { method: 'POST', body: datos }),
    onSuccess: alCambiar,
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
