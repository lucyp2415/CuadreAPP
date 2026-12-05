import { z } from 'zod';
import { type EstadoVenta, MetodoPago, type TasaItbis, TASAS_ITBIS } from '../enums';
import { calcItbis } from '../money';
import { textoRequerido } from './comunes';
import { centavosSchema, EXISTENCIAS_MAXIMAS } from './productos';

/** Nombre de la línea cuando se vende un monto sin producto. */
export const NOMBRE_VENTA_LIBRE = 'Venta libre';
/** Líneas por venta (cota razonable para un colmado). */
export const MAX_LINEAS_VENTA = 100;

const cantidadVentaSchema = z
  .number({ error: 'Escribe la cantidad.' })
  .int('Usa una cantidad entera.')
  .min(1, 'La cantidad tiene que ser al menos 1.')
  .max(EXISTENCIAS_MAXIMAS, 'Esa cantidad es demasiado grande.');

/**
 * Línea de una venta. Con `productoId`, el precio, el ITBIS y el nombre los pone el backend
 * desde la BD (el cliente no decide el precio). Sin `productoId` es una "venta libre": un monto
 * escrito a mano, con su ITBIS.
 */
export const lineaVentaSchema = z.union(
  [
    z.strictObject({
      productoId: z.string().trim().min(1).max(40),
      cantidad: cantidadVentaSchema,
    }),
    z.strictObject({
      nombre: textoRequerido('Escribe qué vendiste.', 80).default(NOMBRE_VENTA_LIBRE),
      precioUnit: centavosSchema('Escribe el monto.').min(
        1,
        'El monto tiene que ser mayor que cero.',
      ),
      itbis: z.literal(TASAS_ITBIS, { error: 'El ITBIS es 0 % o 18 %.' }).default(0),
      cantidad: cantidadVentaSchema.default(1),
    }),
  ],
  { error: 'Cada línea lleva un producto o un monto de venta libre.' },
);
export type LineaVentaInput = z.input<typeof lineaVentaSchema>;
export type LineaVenta = z.output<typeof lineaVentaSchema>;

/** `POST /ventas`. El backend recalcula todos los montos; aquí no viaja ningún total. */
export const crearVentaSchema = z
  .strictObject(
    {
      items: z
        .array(lineaVentaSchema, { error: 'La venta necesita al menos un producto.' })
        .min(1, 'La venta necesita al menos un producto.')
        .max(MAX_LINEAS_VENTA, `Una venta lleva como máximo ${String(MAX_LINEAS_VENTA)} líneas.`),
      metodoPago: z.enum(
        [MetodoPago.EFECTIVO, MetodoPago.TARJETA, MetodoPago.TRANSFERENCIA, MetodoPago.FIADO],
        { error: 'Elige cómo te pagaron.' },
      ),
      /** Efectivo entregado, en centavos. Solo con EFECTIVO; si falta, se asume el monto exacto. */
      recibido: centavosSchema('Escribe cuánto te dieron.').nullable().optional(),
      /** Cliente: obligatorio con FIADO. */
      clienteId: z.string().trim().min(1).max(40).nullable().optional(),
    },
    { error: 'Hay un campo que no se puede usar aquí.' },
  )
  .refine((v) => v.metodoPago !== 'FIADO' || Boolean(v.clienteId), {
    error: 'Para vender fiado elige el cliente.',
    path: ['clienteId'],
  });
export type CrearVentaInput = z.input<typeof crearVentaSchema>;
export type CrearVenta = z.output<typeof crearVentaSchema>;

/** `POST /ventas/:id/anular`. */
export const anularVentaSchema = z.strictObject(
  { motivo: textoRequerido('Escribe por qué anulas la venta.', 160) },
  { error: 'Hay un campo que no se puede usar aquí.' },
);
export type AnularVentaInput = z.input<typeof anularVentaSchema>;
export type AnularVenta = z.output<typeof anularVentaSchema>;

const fechaSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa fechas como 2026-12-04.')
  .refine((f) => !Number.isNaN(Date.parse(`${f}T00:00:00Z`)), 'Esa fecha no existe.');

/** Máximo de días por consulta de ventas. */
export const MAX_DIAS_CONSULTA = 92;

/** Query de `GET /ventas?desde=&hasta=&metodo=` (días en hora de Santo Domingo, inclusive). */
export const listarVentasSchema = z
  .object({
    desde: fechaSchema,
    hasta: fechaSchema,
    metodo: z
      .enum([MetodoPago.EFECTIVO, MetodoPago.TARJETA, MetodoPago.TRANSFERENCIA, MetodoPago.FIADO], {
        error: 'Ese método de pago no existe.',
      })
      .optional(),
  })
  .refine((q) => q.desde <= q.hasta, { error: 'La fecha "desde" va antes de "hasta".' })
  .refine(
    (q) =>
      (Date.parse(`${q.hasta}T00:00:00Z`) - Date.parse(`${q.desde}T00:00:00Z`)) / 86_400_000 <
      MAX_DIAS_CONSULTA,
    { error: `Consulta como máximo ${String(MAX_DIAS_CONSULTA)} días a la vez.` },
  );
export type ListarVentasInput = z.input<typeof listarVentasSchema>;
export type ListarVentas = z.output<typeof listarVentasSchema>;

// ── Cálculo del ticket ────────────────────────────────────────────────────────

/** Línea ya con precio y tasa (del producto o de la venta libre). */
export interface LineaConPrecio {
  nombre: string;
  cantidad: number;
  /** Precio unitario tal como está en el catálogo, en centavos. */
  precioUnit: number;
  tasa: TasaItbis;
}

export interface LineaCalculada extends LineaConPrecio {
  /** ITBIS de la línea, en centavos. */
  itbis: number;
  /** Importe final de la línea (con ITBIS), en centavos. */
  total: number;
}

export interface TotalesVenta {
  lineas: LineaCalculada[];
  /** Suma de las bases (sin ITBIS). */
  subtotal: number;
  itbis: number;
  total: number;
}

/**
 * Calcula el ticket. El ITBIS se calcula por línea (sobre precio × cantidad) y se suma, así el
 * desglose de cada línea cuadra con el total. Siempre `subtotal + itbis === total`.
 * Lo usan el backend (que es la autoridad y guarda el resultado) y la web (para mostrar el
 * total del carrito antes de cobrar).
 */
export function calcularVenta(
  lineas: LineaConPrecio[],
  preciosIncluyenItbis: boolean,
): TotalesVenta {
  let subtotal = 0;
  let itbis = 0;
  let total = 0;
  const calculadas = lineas.map((linea) => {
    const desglose = calcItbis(linea.precioUnit * linea.cantidad, linea.tasa, preciosIncluyenItbis);
    subtotal += desglose.base;
    itbis += desglose.itbis;
    total += desglose.total;
    return { ...linea, itbis: desglose.itbis, total: desglose.total };
  });
  return { lineas: calculadas, subtotal, itbis, total };
}

/** Número de venta para mostrar: `#0001`. */
export function numeroVenta(numero: number): string {
  return `#${String(numero).padStart(4, '0')}`;
}

// ── Respuestas ────────────────────────────────────────────────────────────────

export interface VentaItemDatos {
  id: string;
  productoId: string | null;
  nombre: string;
  cantidad: number;
  precioUnit: number;
  /** ITBIS de la línea en centavos. */
  itbis: number;
  total: number;
}

export interface VentaDatos {
  id: string;
  numero: number;
  creadaEn: string;
  metodoPago: MetodoPago;
  subtotal: number;
  itbis: number;
  descuento: number;
  total: number;
  recibido: number | null;
  devuelta: number | null;
  estado: EstadoVenta;
  motivoAnulacion: string | null;
  usuario: { id: string; nombre: string };
  cliente: { id: string; nombre: string } | null;
  items: VentaItemDatos[];
}

/** Venta en la lista de Movimientos (sin las líneas). */
export type VentaResumen = Omit<VentaDatos, 'items'> & { lineas: number };

export interface ListaVentas {
  ventas: VentaResumen[];
  /** Totales de las ventas COMPLETADAS del rango (las anuladas no suman). */
  resumen: { cantidad: number; total: number; anuladas: number };
}
