/** Un producto tal como lo ven los clientes en el catálogo: sin costo ni existencias. */
export interface ProductoCatalogo {
  id: string;
  nombre: string;
  /** Centavos. Lo que paga el cliente: con el ITBIS sumado si los precios no lo incluyen. */
  precio: number;
  /** Ruta relativa a la API (`/fotos/<nombre>.jpg`) o `null` si no tiene foto. */
  imagenUrl: string | null;
}

export interface CategoriaCatalogo {
  /** `null` = los productos sin categoría ("Otros"), siempre al final. */
  id: string | null;
  nombre: string;
  productos: ProductoCatalogo[];
}

/**
 * `GET /catalogo` (con sesión) y `GET /catalogo/publico/:token` (sin sesión): los productos
 * activos por categoría. Las categorías sin productos no salen.
 */
export interface CatalogoDatos {
  negocio: { nombre: string; telefono: string | null; direccion: string | null };
  categorias: CategoriaCatalogo[];
}

/** `GET /catalogo/enlace` y `POST /catalogo/enlace`: el enlace público (`null` = apagado). */
export interface EnlaceCatalogo {
  token: string | null;
}
