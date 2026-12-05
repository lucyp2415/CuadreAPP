import type { ActualizarGasto, CrearGasto, GastoDatos, ListaGastos } from '@cuadre/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { FiltrosVentas } from '../ventas/ventas-api';

const CLAVES = {
  gastos: ['gastos'] as const,
  lista: (f: FiltrosVentas) => ['gastos', 'lista', f] as const,
  detalle: (id: string) => ['gastos', 'detalle', id] as const,
};

export function useGastos(filtros: FiltrosVentas, habilitado = true) {
  return useQuery({
    queryKey: CLAVES.lista(filtros),
    enabled: habilitado,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ desde: filtros.desde, hasta: filtros.hasta });
      if (filtros.metodo) params.set('metodo', filtros.metodo);
      return api<ListaGastos>(`/gastos?${params.toString()}`, { signal });
    },
  });
}

export function useGasto(id: string) {
  return useQuery({
    queryKey: CLAVES.detalle(id),
    queryFn: ({ signal }) => api<GastoDatos>(`/gastos/${encodeURIComponent(id)}`, { signal }),
  });
}

export function useCrearGasto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearGasto) => api<GastoDatos>('/gastos', { method: 'POST', body: datos }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVES.gastos }),
  });
}

export function useActualizarGasto(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: ActualizarGasto) =>
      api<GastoDatos>(`/gastos/${encodeURIComponent(id)}`, { method: 'PATCH', body: datos }),
    onSuccess: (gasto) => {
      queryClient.setQueryData(CLAVES.detalle(id), gasto);
      void queryClient.invalidateQueries({ queryKey: [...CLAVES.gastos, 'lista'] });
    },
  });
}

export function useEliminarGasto(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<undefined>(`/gastos/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: CLAVES.detalle(id) });
      void queryClient.invalidateQueries({ queryKey: [...CLAVES.gastos, 'lista'] });
    },
  });
}
