import { z } from 'zod';
import { TASAS_ITBIS, type TasaItbis } from '../enums';
import { textoOpcional, textoRequerido } from './comunes';

/** Mayor monto que cabe en una columna `Int` de PostgreSQL: RD$ 21,474,836.47. */
export const MONTO_MAXIMO = 2_147_483_647;
/** Mayor cantidad de existencias que se acepta en un producto o ajuste. */
export const EXISTENCIAS_MAXIMAS = 1_000_000;

/** Monto en centavos enteros, sin negativos. */
export function centavosSchema(mensajeVacio: string) {
  return z
    .number({ error: mensajeVacio })
    .int('El monto va en centavos enteros.')
    .min(0, 'El monto no puede ser negativo.')
    .max(MONTO_MAXIMO, 'Ese monto es demasiado grande.');
}

function cantidadSchema(mensajeVacio: string) {
  return z
    .number({ error: mensajeVacio })
    .int('Usa una cantidad entera.')
    .min(0, 'La cantidad no puede ser negativa.')
    .max(EXISTENCIAS_MAXIMAS, 'Esa cantidad es demasiado grande.');
}

const itbisSchema = z.literal(TASAS_ITBIS, { error: 'El ITBIS es 0 % o 18 %.' });

/** Id de categoría; `null` o `''` quita la categoría. */
const categoriaIdSchema = z
  .string()
  .trim()
  .max(40, 'Esa categoría no existe.')
  .transform((valor) => (valor === '' ? null : valor))
  .nullable()
  .optional();

// ── Categorías ────────────────────────────────────────────────────────────────

/** `POST /categorias` y `PATCH /categorias/:id`. */
export const categoriaSchema = z.strictObject(
  { nombre: textoRequerido('Escribe el nombre de la categoría.', 40) },
  { error: 'Hay un campo que no se puede usar aquí.' },
);
export type CategoriaInput = z.input<typeof categoriaSchema>;
export type CategoriaEntrada = z.output<typeof categoriaSchema>;

export interface CategoriaDatos {
  id: string;
  nombre: string;
  /** Productos activos en la categoría. */
  productos: number;
}

// ── Productos ─────────────────────────────────────────────────────────────────

const camposProducto = {
  nombre: textoRequerido('Escribe el nombre del producto.', 80),
  codigo: textoOpcional(40),
  categoriaId: categoriaIdSchema,
  precio: centavosSchema('Escribe el precio.').min(1, 'El precio tiene que ser mayor que cero.'),
  costo: centavosSchema('Escribe el costo.').nullable().optional(),
  itbis: itbisSchema,
};

/** `POST /productos` (solo el dueño). Las existencias iniciales solo se ponen al crearlo. */
export const crearProductoSchema = z.strictObject(
  {
    ...camposProducto,
    existencias: cantidadSchema('Escribe las existencias.').default(0),
  },
  { error: 'Hay un campo que no se puede usar aquí.' },
);
export type CrearProductoInput = z.input<typeof crearProductoSchema>;
export type CrearProducto = z.output<typeof crearProductoSchema>;

/**
 * `PATCH /productos/:id` (solo el dueño). Solo cambia lo que se envía. Las existencias no se
 * cambian aquí sino con un ajuste (`POST /productos/:id/ajuste-stock`), que queda auditado.
 */
export const actualizarProductoSchema = z.strictObject(
  {
    nombre: camposProducto.nombre.optional(),
    codigo: camposProducto.codigo,
    categoriaId: camposProducto.categoriaId,
    precio: camposProducto.precio.optional(),
    costo: camposProducto.costo,
    itbis: camposProducto.itbis.optional(),
    activo: z.boolean({ error: 'Indica sí o no.' }).optional(),
  },
  { error: 'Hay un campo que no se puede cambiar aquí (las existencias se ajustan aparte).' },
);
export type ActualizarProductoInput = z.input<typeof actualizarProductoSchema>;
export type ActualizarProducto = z.output<typeof actualizarProductoSchema>;

/** Tipos de ajuste de existencias. */
export const TipoAjuste = {
  /** Entró mercancía: suma. */
  ENTRADA: 'ENTRADA',
  /** Salió sin venderse (se dañó, se venció, consumo): resta. */
  SALIDA: 'SALIDA',
  /** Se contó lo que hay: fija la cantidad. */
  CONTEO: 'CONTEO',
} as const;
export type TipoAjuste = (typeof TipoAjuste)[keyof typeof TipoAjuste];

/** `POST /productos/:id/ajuste-stock` (solo el dueño). */
export const ajusteStockSchema = z
  .strictObject(
    {
      tipo: z.enum([TipoAjuste.ENTRADA, TipoAjuste.SALIDA, TipoAjuste.CONTEO], {
        error: 'Elige qué pasó: entró, salió o lo contaste.',
      }),
      cantidad: cantidadSchema('Escribe la cantidad.'),
      motivo: textoOpcional(120),
    },
    { error: 'Hay un campo que no se puede usar aquí.' },
  )
  .refine((ajuste) => ajuste.tipo === TipoAjuste.CONTEO || ajuste.cantidad > 0, {
    error: 'La cantidad tiene que ser mayor que cero.',
    path: ['cantidad'],
  });
export type AjusteStockInput = z.input<typeof ajusteStockSchema>;
export type AjusteStock = z.output<typeof ajusteStockSchema>;

/** Productos por página en `GET /productos`. */
export const PRODUCTOS_POR_PAGINA = 30;

/**
 * Query de `GET /productos?buscar=&categoriaId=&agotados=&desactivados=&page=`.
 * `desactivados=true` lista solo los desactivados (solo el dueño).
 */
export const listarProductosSchema = z.object({
  desactivados: z
    .enum(['true', 'false'], { error: 'desactivados es true o false.' })
    .transform((valor) => valor === 'true')
    .optional(),
  buscar: z.string().trim().max(80, 'Esa búsqueda es demasiado larga.').optional(),
  categoriaId: z.string().trim().max(40).optional(),
  agotados: z
    .enum(['true', 'false'], { error: 'agotados es true o false.' })
    .transform((valor) => valor === 'true')
    .optional(),
  page: z.coerce
    .number({ error: 'La página tiene que ser un número.' })
    .int('La página tiene que ser un número entero.')
    .min(1, 'La página empieza en 1.')
    .max(10_000, 'Esa página no existe.')
    .default(1),
});
export type ListarProductosInput = z.input<typeof listarProductosSchema>;
export type ListarProductos = z.output<typeof listarProductosSchema>;

export interface ProductoDatos {
  id: string;
  nombre: string;
  codigo: string | null;
  categoria: { id: string; nombre: string } | null;
  /** Centavos. */
  precio: number;
  /** Centavos. Solo lo ve el dueño (el cajero no ve ganancia); para el cajero es `null`. */
  costo: number | null;
  itbis: TasaItbis;
  existencias: number;
  imagenUrl: string | null;
  activo: boolean;
}

export interface Pagina<T> {
  items: T[];
  total: number;
  pagina: number;
  porPagina: number;
}

/** Respuesta de `POST /productos/:id/ajuste-stock`. */
export interface AjusteStockRespuesta {
  producto: ProductoDatos;
  antes: number;
  despues: number;
}
