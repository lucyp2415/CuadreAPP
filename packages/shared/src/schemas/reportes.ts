import { z } from 'zod';
import type { MetodoPago } from '../enums';
import type { VentasPorMetodo } from './caja';
import { fechaSchema } from './ventas';

/** Los reportes abarcan como máximo un año. */
export const MAX_DIAS_REPORTE = 366;

interface Rango {
  desde: string;
  hasta: string;
}

const enOrden = (q: Rango) => q.desde <= q.hasta;
const dentroDelMaximo = (q: Rango) =>
  (Date.parse(`${q.hasta}T00:00:00Z`) - Date.parse(`${q.desde}T00:00:00Z`)) / 86_400_000 <
  MAX_DIAS_REPORTE;
const ERROR_ORDEN = { error: 'La fecha "desde" va antes de "hasta".' };
const ERROR_MAXIMO = { error: `Consulta como máximo ${String(MAX_DIAS_REPORTE)} días a la vez.` };

/** `?desde=&hasta=` (días de Santo Domingo, inclusive). */
export const rangoReporteSchema = z
  .object({ desde: fechaSchema, hasta: fechaSchema })
  .refine(enOrden, ERROR_ORDEN)
  .refine(dentroDelMaximo, ERROR_MAXIMO);
export type RangoReporte = z.infer<typeof rangoReporteSchema>;

/** `GET /reportes/productos-top?desde=&hasta=&limite=`. */
export const productosTopSchema = z
  .object({
    desde: fechaSchema,
    hasta: fechaSchema,
    limite: z.coerce.number().int().min(1).max(50).default(10),
  })
  .refine(enOrden, ERROR_ORDEN)
  .refine(dentroDelMaximo, ERROR_MAXIMO);
export type ProductosTopQuery = z.infer<typeof productosTopSchema>;
// ── Respuestas ────────────────────────────────────────────────────────────────

/**
 * Ganancia estimada (solo el dueño): ventas sin ITBIS y ya con descuento, menos el costo de lo
 * vendido (el costo que tenía cada producto al venderse), menos los gastos.
 */
export interface GananciaEstimada {
  ventasSinItbis: number;
  costoVendido: number;
  gastos: number;
  ganancia: number;
  /** Unidades vendidas sin costo conocido (venta libre o producto sin costo): no restan nada. */
  unidadesSinCosto: number;
}

/** `GET /reportes/resumen`. Solo cuenta ventas completadas (las anuladas aparecen aparte). */
export interface ResumenReporte {
  desde: string;
  hasta: string;
  ventas: { cantidad: number; total: number };
  gastos: { cantidad: number; total: number };
  /** Ventas − gastos. */
  balance: number;
  /** Una venta combinada suma su parte a cada uno de sus métodos. */
  ventasPorMetodo: VentasPorMetodo[];
  anuladas: { cantidad: number; total: number };
  /** `null` para el cajero: no ve la ganancia. */
  ganancia: GananciaEstimada | null;
}

export interface ProductoTop {
  productoId: string;
  nombre: string;
  cantidad: number;
  /** Importe vendido a precio de lista (con ITBIS, antes del descuento de la venta). */
  total: number;
}

export interface ProductosTop {
  productos: ProductoTop[];
}

export interface DiaReporte {
  dia: string;
  ventas: number;
  cantidadVentas: number;
  gastos: number;
}

/** `GET /reportes/ventas-por-dia`: todos los días del rango, también los que no tuvieron nada. */
export interface VentasPorDia {
  dias: DiaReporte[];
}

/** Orden fijo de los métodos de pago en reportes y en la caja. */
export const ORDEN_METODOS: MetodoPago[] = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'FIADO'];
