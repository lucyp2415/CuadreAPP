import type { AbrirCaja, CajaActual, CajaConResumen, CerrarCaja, ListaCajas } from '@cuadre/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';

const CLAVES = {
  actual: ['caja', 'actual'] as const,
  historial: ['caja', 'historial'] as const,
};

/** La caja abierta con su resumen. Se refresca al volver a la pantalla y cada 30 s. */
export function useCajaActual() {
  return useQuery({
    queryKey: CLAVES.actual,
    queryFn: ({ signal }) => api<CajaActual>('/caja/actual', { signal }),
    staleTime: 0,
    refetchInterval: 30_000,
  });
}

export function useAbrirCaja() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: AbrirCaja) =>
      api<CajaConResumen>('/caja/abrir', { method: 'POST', body: datos }),
    onSuccess: (caja) => {
      queryClient.setQueryData<CajaActual>(CLAVES.actual, { caja });
    },
    // Si alguien más la abrió primero, mostramos la que está abierta.
    onError: () => queryClient.invalidateQueries({ queryKey: CLAVES.actual }),
  });
}

export function useCerrarCaja() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CerrarCaja) =>
      api<CajaConResumen>('/caja/cerrar', { method: 'POST', body: datos }),
    onSuccess: () => {
      queryClient.setQueryData<CajaActual>(CLAVES.actual, { caja: null });
      void queryClient.invalidateQueries({ queryKey: CLAVES.historial });
    },
    onError: () => queryClient.invalidateQueries({ queryKey: CLAVES.actual }),
  });
}

/** Una caja con su resumen, para ver o reimprimir el recibo de cierre. */
export function useCaja(id: string) {
  return useQuery({
    queryKey: ['caja', 'una', id],
    queryFn: ({ signal }) => api<CajaConResumen>(`/caja/${encodeURIComponent(id)}`, { signal }),
  });
}

/** Cajas cerradas por páginas (las más recientes primero). */
export function useHistorialCaja() {
  return useInfiniteQuery({
    queryKey: CLAVES.historial,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limite: '20' });
      if (pageParam) params.set('antesDe', pageParam);
      return api<ListaCajas>(`/caja/historial?${params.toString()}`, { signal });
    },
    getNextPageParam: (pagina) => pagina.siguiente,
  });
}
