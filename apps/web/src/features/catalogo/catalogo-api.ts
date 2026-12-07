import type { CatalogoDatos, CategoriaCatalogo, EnlaceCatalogo } from '@cuadre/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { CLAVE_CATALOGO } from '../inventario/inventario-api';

const CLAVE_ENLACE = ['catalogo-enlace'] as const;

export function useCatalogo() {
  return useQuery({
    queryKey: CLAVE_CATALOGO,
    queryFn: ({ signal }) => api<CatalogoDatos>('/catalogo', { signal }),
  });
}

/** Catálogo por el enlace público: sin sesión. */
export function useCatalogoPublico(token: string) {
  return useQuery({
    queryKey: ['catalogo-publico', token],
    queryFn: ({ signal }) =>
      api<CatalogoDatos>(`/catalogo/publico/${encodeURIComponent(token)}`, {
        signal,
        publica: true,
      }),
  });
}

export function useEnlaceCatalogo() {
  return useQuery({
    queryKey: CLAVE_ENLACE,
    queryFn: ({ signal }) => api<EnlaceCatalogo>('/catalogo/enlace', { signal }),
  });
}

export function useCrearEnlace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<EnlaceCatalogo>('/catalogo/enlace', { method: 'POST' }),
    onSuccess: (enlace) => {
      queryClient.setQueryData(CLAVE_ENLACE, enlace);
    },
  });
}

export function useApagarEnlace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<undefined>('/catalogo/enlace', { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.setQueryData<EnlaceCatalogo>(CLAVE_ENLACE, { token: null });
    },
  });
}

/** Clave de una categoría en la URL y en los filtros: su id, u `otros` para "sin categoría". */
export function claveCategoria(categoria: CategoriaCatalogo): string {
  return categoria.id ?? 'otros';
}

/** Las categorías elegidas (todas si no se eligió ninguna). */
export function filtrarCategorias(
  categorias: CategoriaCatalogo[],
  elegidas: readonly string[],
): CategoriaCatalogo[] {
  if (elegidas.length === 0) return categorias;
  return categorias.filter((c) => elegidas.includes(claveCategoria(c)));
}

/** `?categorias=a,b` → `['a', 'b']`. */
export function leerElegidas(valor: string | null): string[] {
  return (valor ?? '')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
}

/** Enlace público completo, con las categorías elegidas si no son todas. */
export function urlPublica(token: string, elegidas: readonly string[]): string {
  const base = `${window.location.origin}/c/${encodeURIComponent(token)}`;
  // Las claves son ids (letras y números) u `otros`: la coma queda legible sin codificar.
  return elegidas.length > 0
    ? `${base}?categorias=${elegidas.map(encodeURIComponent).join(',')}`
    : base;
}
