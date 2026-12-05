import type { ProductosTop, ResumenReporte, VentasPorDia } from '@cuadre/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';

export interface Rango {
  desde: string;
  hasta: string;
}

function consulta(rango: Rango, extra: Record<string, string> = {}) {
  return new URLSearchParams({ desde: rango.desde, hasta: rango.hasta, ...extra }).toString();
}

// Los reportes se recalculan cada vez que se abre la pantalla: siempre con lo último registrado.

export function useResumen(rango: Rango) {
  return useQuery({
    queryKey: ['reportes', 'resumen', rango],
    queryFn: ({ signal }) =>
      api<ResumenReporte>(`/reportes/resumen?${consulta(rango)}`, { signal }),
    staleTime: 0,
  });
}

export function useVentasPorDia(rango: Rango) {
  return useQuery({
    queryKey: ['reportes', 'por-dia', rango],
    queryFn: ({ signal }) =>
      api<VentasPorDia>(`/reportes/ventas-por-dia?${consulta(rango)}`, { signal }),
    staleTime: 0,
  });
}

export function useProductosTop(rango: Rango) {
  return useQuery({
    queryKey: ['reportes', 'productos-top', rango],
    queryFn: ({ signal }) =>
      api<ProductosTop>(`/reportes/productos-top?${consulta(rango, { limite: '10' })}`, {
        signal,
      }),
    staleTime: 0,
  });
}
