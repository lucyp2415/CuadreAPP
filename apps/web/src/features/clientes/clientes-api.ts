import type {
  AbonoRespuesta,
  ActualizarCliente,
  ClienteDatos,
  CrearAbono,
  CrearCliente,
  EstadoCuenta,
  ListaDeudores,
} from '@cuadre/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';

const CLAVES = {
  clientes: ['clientes'] as const,
  lista: (buscar: string) => ['clientes', 'lista', buscar] as const,
  deudores: ['clientes', 'deudores'] as const,
  estado: (id: string) => ['clientes', 'estado', id] as const,
};

/** Todos los clientes (por nombre) o los que coinciden con `buscar`. */
export function useClientes(buscar = '', habilitado = true) {
  return useQuery({
    queryKey: CLAVES.lista(buscar),
    enabled: habilitado,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (buscar) params.set('buscar', buscar);
      const query = params.toString();
      return api<ClienteDatos[]>(`/clientes${query ? `?${query}` : ''}`, { signal });
    },
  });
}

export function useDeudores() {
  return useQuery({
    queryKey: CLAVES.deudores,
    queryFn: ({ signal }) => api<ListaDeudores>('/fiado/deudores', { signal }),
  });
}

export function useEstadoCuenta(id: string) {
  return useQuery({
    queryKey: CLAVES.estado(id),
    queryFn: ({ signal }) =>
      api<EstadoCuenta>(`/clientes/${encodeURIComponent(id)}/estado-cuenta`, { signal }),
  });
}

/** Cualquier cambio de clientes o de su fiado refresca todo lo de clientes. */
function useRefrescarClientes() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: CLAVES.clientes });
}

export function useCrearCliente() {
  const refrescar = useRefrescarClientes();
  return useMutation({
    mutationFn: (datos: CrearCliente) =>
      api<ClienteDatos>('/clientes', { method: 'POST', body: datos }),
    onSuccess: refrescar,
  });
}

export function useActualizarCliente(id: string) {
  const refrescar = useRefrescarClientes();
  return useMutation({
    mutationFn: (datos: ActualizarCliente) =>
      api<ClienteDatos>(`/clientes/${encodeURIComponent(id)}`, { method: 'PATCH', body: datos }),
    onSuccess: refrescar,
  });
}

export function useEliminarCliente(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<undefined>(`/clientes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: CLAVES.estado(id) });
      void queryClient.invalidateQueries({ queryKey: CLAVES.clientes });
    },
  });
}

export function useAbonar() {
  const refrescar = useRefrescarClientes();
  return useMutation({
    mutationFn: (datos: CrearAbono) =>
      api<AbonoRespuesta>('/fiado/abonos', { method: 'POST', body: datos }),
    onSuccess: refrescar,
  });
}
