import { z } from 'zod';
import { type EstadoVenta, MetodoPago, type TasaItbis, TASAS_ITBIS } from '../enums';
import { calcItbis, dividirRedondeado } from '../money';
import { type MetodoDinero, metodoDineroSchema } from './clientes';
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
 * Línea de una venta. Con `productoId`, el ITBIS y el nombre los pone el backend desde la BD, y
 * también el precio, salvo que se cambie a mano en esta venta (`precioUnit`, p. ej. precio
 * especial a un cliente o al por mayor): entonces se cobra ese y se guarda el normal en
 * `precioLista`. Sin `productoId` es una "venta libre": un monto escrito a mano, con su ITBIS.
 */
export const lineaVentaSchema = z.union(
  [
    z.strictObject({
      productoId: z.string().trim().min(1).max(40),
      cantidad: cantidadVentaSchema,
      /** Precio por unidad cambiado para esta venta (mismo criterio de ITBIS que el catálogo). */
      precioUnit: centavosSchema('Escribe el precio.')
        .min(1, 'El precio tiene que ser mayor que cero.')
        .optional(),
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

/** Porcentaje de descuento: de 0 a 100, con hasta dos decimales. */
export const descuentoPorcentajeSchema = z
  .number({ error: 'Escribe el porcentaje de descuento.' })
  .min(0, 'El descuento no puede ser negativo.')
  .max(100, 'El descuento no puede pasar de 100 %.')
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, {
    error: 'Usa como máximo dos decimales en el descuento.',
  });

/** `10.5` (%) → `1050` centésimas de punto, como se guarda en la venta. */
export function porcentajeACentesimas(porcentaje: number): number {
  return Math.round(porcentaje * 100);
}

/** `1050` → `10.5 %`. */
export function formatPorcentaje(centesimas: number): string {
  return `${(centesimas / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} %`;
}

/** Una parte de un pago combinado. */
export const pagoVentaSchema = z.strictObject(
  {
    metodo: metodoDineroSchema,
    monto: centavosSchema('Escribe el monto de cada método.').min(
      1,
      'Cada método del pago combinado lleva un monto mayor que cero.',
    ),
  },
  { error: 'Hay un campo que no se puede usar aquí.' },
);
export type PagoVentaEntrada = z.output<typeof pagoVentaSchema>;

/** `POST /ventas`. El backend recalcula todos los montos; aquí no viaja ningún total. */
export const crearVentaSchema = z
  .strictObject(
    {
      items: z
        .array(lineaVentaSchema, { error: 'La venta necesita al menos un producto.' })
        .min(1, 'La venta necesita al menos un producto.')
        .max(MAX_LINEAS_VENTA, `Una venta lleva como máximo ${String(MAX_LINEAS_VENTA)} líneas.`),
      metodoPago: z.enum(
        [
          MetodoPago.EFECTIVO,
          MetodoPago.TARJETA,
          MetodoPago.TRANSFERENCIA,
          MetodoPago.FIADO,
          MetodoPago.MIXTO,
        ],
        { error: 'Elige cómo te pagaron.' },
      ),
      /**
       * Solo con MIXTO: cuánto va por cada método (dos o tres, sin repetir). Tienen que sumar el
       * total que calcula el backend.
       */
      pagos: z.array(pagoVentaSchema).max(3, 'Usa como máximo tres métodos.').optional(),
      /**
       * Efectivo entregado, en centavos. Con EFECTIVO o con la parte en efectivo de un MIXTO; si
       * falta, se asume el monto exacto.
       */
      recibido: centavosSchema('Escribe cuánto te dieron.').nullable().optional(),
      /** Descuento a toda la venta, en porcentaje (`10` = 10 %, hasta dos decimales). */
      descuentoPorcentaje: descuentoPorcentajeSchema.optional(),
      /** Cliente: obligatorio con FIADO. */
      clienteId: z.string().trim().min(1).max(40).nullable().optional(),
      /**
       * Quién atendió. Obligatorio si el negocio tiene vendedores activos (lo exige el backend:
       * 400 `VENDEDOR_REQUERIDO`).
       */
      vendedorId: z.string().trim().min(1).max(40).nullable().optional(),
    },
    { error: 'Hay un campo que no se puede usar aquí.' },
  )
  .refine((v) => v.metodoPago !== 'FIADO' || Boolean(v.clienteId), {
    error: 'Para vender fiado elige el cliente.',
    path: ['clienteId'],
  })
  .refine((v) => v.metodoPago === 'MIXTO' || v.pagos === undefined, {
    error: 'Solo el pago combinado lleva varios métodos.',
    path: ['pagos'],
  })
  .refine((v) => v.metodoPago !== 'MIXTO' || (v.pagos?.length ?? 0) >= 2, {
    error: 'Para el pago combinado pon al menos dos métodos con su monto.',
    path: ['pagos'],
  })
  .refine((v) => new Set(v.pagos?.map((p) => p.metodo)).size === (v.pagos?.length ?? 0), {
    error: 'Cada método va una sola vez en el pago combinado.',
    path: ['pagos'],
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

/** Día `AAAA-MM-DD` (de Santo Domingo). */
export const fechaSchema = z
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
  /** ITBIS de la línea (ya con el descuento aplicado), en centavos. */
  itbis: number;
  /** Importe de la línea a precio de lista (con ITBIS, sin descuento), en centavos. */
  total: number;
}

export interface TotalesVenta {
  lineas: LineaCalculada[];
  /** Suma de las bases sin ITBIS, antes del descuento. */
  subtotal: number;
  /** Descuento sobre la base (sin ITBIS). */
  descuento: number;
  /** ITBIS sobre la base ya descontada. */
  itbis: number;
  total: number;
}

/**
 * Calcula el ticket. Por cada línea: el descuento se resta del importe (precio × cantidad) y el
 * ITBIS se calcula sobre lo que queda; luego se suma. Siempre
 * `subtotal − descuento + itbis === total`, y sin descuento el resultado es idéntico al de antes.
 * Lo usan el backend (que es la autoridad y guarda el resultado) y la web (para mostrar el
 * total del carrito antes de cobrar).
 *
 * @param descuentoCentesimas porcentaje en centésimas de punto (`1050` = 10.50 %).
 */
export function calcularVenta(
  lineas: LineaConPrecio[],
  preciosIncluyenItbis: boolean,
  descuentoCentesimas = 0,
): TotalesVenta {
  let subtotal = 0;
  let descuento = 0;
  let itbis = 0;
  let total = 0;
  const calculadas = lineas.map((linea) => {
    const importe = linea.precioUnit * linea.cantidad;
    const lista = calcItbis(importe, linea.tasa, preciosIncluyenItbis);
    const rebaja = dividirRedondeado(importe * descuentoCentesimas, 10_000);
    const neto =
      rebaja === 0 ? lista : calcItbis(importe - rebaja, linea.tasa, preciosIncluyenItbis);
    subtotal += lista.base;
    descuento += lista.base - neto.base;
    itbis += neto.itbis;
    total += neto.total;
    return { ...linea, itbis: neto.itbis, total: lista.total };
  });
  return { lineas: calculadas, subtotal, descuento, itbis, total };
}
/** Se suma al correlativo al mostrarlo, para que la primera venta sea la #10001. */
export const BASE_NUMERO_VENTA = 10_000;

/** Número de venta para mostrar: la venta 1 es `#10001` (en la BD sigue siendo 1). */
export function numeroVenta(numero: number): string {
  return `#${String(BASE_NUMERO_VENTA + numero)}`;
}

// ── Respuestas ────────────────────────────────────────────────────────────────

export interface VentaItemDatos {
  id: string;
  productoId: string | null;
  nombre: string;
  cantidad: number;
  /** Precio cobrado por unidad. */
  precioUnit: number;
  /** Precio normal del catálogo si en esta venta se cobró otro; `null` si se cobró el normal. */
  precioLista: number | null;
  /** ITBIS de la línea en centavos. */
  itbis: number;
  total: number;
}

/** Cuánto entró por cada método (una sola parte si no es combinado). */
export interface PagoVenta {
  metodo: MetodoDinero | 'FIADO';
  monto: number;
}

export interface VentaDatos {
  id: string;
  numero: number;
  creadaEn: string;
  metodoPago: MetodoPago;
  subtotal: number;
  itbis: number;
  descuento: number;
  /** Porcentaje de descuento en centésimas (`1050` = 10.50 %). */
  descuentoPct: number;
  total: number;
  /** Reparto por método. Con un solo método, una parte con el total. */
  pagos: PagoVenta[];
  recibido: number | null;
  devuelta: number | null;
  estado: EstadoVenta;
  motivoAnulacion: string | null;
  usuario: { id: string; nombre: string };
  cliente: { id: string; nombre: string } | null;
  /** Quién atendió (`null` en ventas sin vendedor). */
  vendedor: { id: string; nombre: string } | null;
  items: VentaItemDatos[];
}

/** Venta en la lista de Movimientos (sin las líneas). */
export type VentaResumen = Omit<VentaDatos, 'items'> & { lineas: number };

export interface ListaVentas {
  ventas: VentaResumen[];
  /** Totales de las ventas COMPLETADAS del rango (las anuladas no suman). */
  resumen: { cantidad: number; total: number; anuladas: number };
}
