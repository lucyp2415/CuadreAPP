import type {
  ActualizarProducto,
  AjusteStock,
  AjusteStockRespuesta,
  CategoriaDatos,
  CategoriaEntrada,
  CrearProducto,
  Pagina,
  ProductoDatos,
} from '@cuadre/shared';
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from '../../lib/api';

export interface FiltrosProductos {
  buscar?: string;
  categoriaId?: string;
  agotados?: boolean;
  /** Solo los desactivados (solo el dueño). */
  desactivados?: boolean;
}

const CLAVES = {
  productos: ['productos'] as const,
  lista: (filtros: FiltrosProductos) => ['productos', 'lista', filtros] as const,
  detalle: (id: string) => ['productos', 'detalle', id] as const,
  agotados: ['productos', 'agotados'] as const,
  categorias: ['categorias'] as const,
};

/** Clave del catálogo: cambia con los productos (nombre, precio, foto). */
export const CLAVE_CATALOGO = ['catalogo'] as const;

function query(filtros: FiltrosProductos, page: number): string {
  const params = new URLSearchParams();
  if (filtros.buscar) params.set('buscar', filtros.buscar);
  if (filtros.categoriaId) params.set('categoriaId', filtros.categoriaId);
  if (filtros.agotados) params.set('agotados', 'true');
  if (filtros.desactivados) params.set('desactivados', 'true');
  if (page > 1) params.set('page', String(page));
  const texto = params.toString();
  return texto ? `?${texto}` : '';
}

/** Lista de productos por páginas ("Ver más"). Mantiene la anterior mientras carga otra búsqueda. */
export function useProductos(filtros: FiltrosProductos) {
  return useInfiniteQuery({
    queryKey: CLAVES.lista(filtros),
    queryFn: ({ pageParam, signal }) =>
      api<Pagina<ProductoDatos>>(`/productos${query(filtros, pageParam)}`, { signal }),
    initialPageParam: 1,
    getNextPageParam: (ultima) =>
      ultima.pagina * ultima.porPagina < ultima.total ? ultima.pagina + 1 : undefined,
    placeholderData: keepPreviousData,
  });
}

/** Cuántos productos activos están agotados (para la alerta de Inventario). */
export function useCantidadAgotados() {
  return useQuery({
    queryKey: CLAVES.agotados,
    queryFn: ({ signal }) =>
      api<Pagina<ProductoDatos>>('/productos?agotados=true', { signal }).then((p) => p.total),
  });
}

export function useProducto(id: string) {
  return useQuery({
    queryKey: CLAVES.detalle(id),
    queryFn: ({ signal }) => api<ProductoDatos>(`/productos/${encodeURIComponent(id)}`, { signal }),
  });
}

/** Tras cambiar un producto: guarda el detalle y refresca listas y conteos. */
function useAlGuardarProducto() {
  const queryClient = useQueryClient();
  return (producto: ProductoDatos) => {
    queryClient.setQueryData(CLAVES.detalle(producto.id), producto);
    void queryClient.invalidateQueries({ queryKey: CLAVES.productos });
    void queryClient.invalidateQueries({ queryKey: CLAVES.categorias });
    void queryClient.invalidateQueries({ queryKey: CLAVE_CATALOGO });
  };
}

export function useCrearProducto() {
  const alGuardar = useAlGuardarProducto();
  return useMutation({
    mutationFn: (datos: CrearProducto) =>
      api<ProductoDatos>('/productos', { method: 'POST', body: datos }),
    onSuccess: alGuardar,
  });
}

export function useActualizarProducto(id: string) {
  const alGuardar = useAlGuardarProducto();
  return useMutation({
    mutationFn: (datos: ActualizarProducto) =>
      api<ProductoDatos>(`/productos/${encodeURIComponent(id)}`, { method: 'PATCH', body: datos }),
    onSuccess: alGuardar,
  });
}

export function useDesactivarProducto(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<undefined>(`/productos/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CLAVES.productos });
      void queryClient.invalidateQueries({ queryKey: CLAVES.categorias });
    },
  });
}

/** Sube una foto ya reducida (`reducirFoto`) para el producto. */
export function subirFoto(id: string, foto: Blob): Promise<ProductoDatos> {
  const datos = new FormData();
  datos.append('foto', foto, 'foto.jpg');
  return api<ProductoDatos>(`/productos/${encodeURIComponent(id)}/foto`, {
    method: 'PUT',
    body: datos,
  });
}

export function useSubirFoto(id: string) {
  const alGuardar = useAlGuardarProducto();
  return useMutation({
    mutationFn: (foto: Blob) => subirFoto(id, foto),
    onSuccess: alGuardar,
  });
}

export function useQuitarFoto(id: string) {
  const alGuardar = useAlGuardarProducto();
  return useMutation({
    mutationFn: () =>
      api<ProductoDatos>(`/productos/${encodeURIComponent(id)}/foto`, { method: 'DELETE' }),
    onSuccess: alGuardar,
  });
}

export function useAjustarStock(id: string) {
  const alGuardar = useAlGuardarProducto();
  return useMutation({
    mutationFn: (ajuste: AjusteStock) =>
      api<AjusteStockRespuesta>(`/productos/${encodeURIComponent(id)}/ajuste-stock`, {
        method: 'POST',
        body: ajuste,
      }),
    onSuccess: (respuesta) => {
      alGuardar(respuesta.producto);
    },
  });
}

export function useCategorias() {
  return useQuery({
    queryKey: CLAVES.categorias,
    queryFn: ({ signal }) => api<CategoriaDatos[]>('/categorias', { signal }),
  });
}

export function useCrearCategoria() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CategoriaEntrada) =>
      api<CategoriaDatos>('/categorias', { method: 'POST', body: datos }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVES.categorias }),
  });
}

export function useRenombrarCategoria() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...datos }: CategoriaEntrada & { id: string }) =>
      api<CategoriaDatos>(`/categorias/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: datos,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CLAVES.categorias });
      // Los productos muestran el nombre de su categoría.
      void queryClient.invalidateQueries({ queryKey: CLAVES.productos });
    },
  });
}

export function useEliminarCategoria() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<undefined>(`/categorias/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CLAVES.categorias });
      void queryClient.invalidateQueries({ queryKey: CLAVES.productos });
    },
  });
}
