import { z } from 'zod';
import { dividirRedondeado } from '../money';
import { textoRequerido } from './comunes';

/**
 * Vendedores: una lista de nombres del negocio (no son cuentas, no entran a Cuadre). Quien cobra
 * elige en cada venta quién atendió. Cada uno tiene su porcentaje de comisión.
 */

/** Porcentaje de comisión: de 0 a 100, con hasta dos decimales (como el descuento). */
export const comisionPorcentajeSchema = z
  .number({ error: 'Escribe el porcentaje de comisión.' })
  .min(0, 'La comisión no puede ser negativa.')
  .max(100, 'La comisión no puede pasar de 100 %.')
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, {
    error: 'Usa como máximo dos decimales en la comisión.',
  });

/** `POST /vendedores` (solo el dueño). */
export const crearVendedorSchema = z.strictObject(
  {
    nombre: textoRequerido('Escribe el nombre.', 80),
    /** `5` = 5 %, hasta dos decimales. */
    comisionPorcentaje: comisionPorcentajeSchema,
  },
  { error: 'Hay un campo que no se puede usar aquí.' },
);
export type CrearVendedorInput = z.input<typeof crearVendedorSchema>;
export type CrearVendedor = z.output<typeof crearVendedorSchema>;

/** `PATCH /vendedores/:id` (solo el dueño). Solo cambia lo que se envía. */
export const actualizarVendedorSchema = z.strictObject(
  {
    nombre: textoRequerido('Escribe el nombre.', 80).optional(),
    comisionPorcentaje: comisionPorcentajeSchema.optional(),
    activo: z.boolean({ error: 'Indica sí o no.' }).optional(),
  },
  { error: 'Hay un campo que no se puede cambiar aquí.' },
);
export type ActualizarVendedorInput = z.input<typeof actualizarVendedorSchema>;
export type ActualizarVendedor = z.output<typeof actualizarVendedorSchema>;

export interface Vendedor {
  id: string;
  nombre: string;
  /**
   * Comisión en centésimas de punto (`500` = 5 %). `null` para el cajero: solo el dueño ve
   * las comisiones.
   */
  comisionPct: number | null;
  activo: boolean;
}

/**
 * Comisión de una venta: el porcentaje sobre el total cobrado (con ITBIS si lo lleva),
 * redondeado al centavo. Se calcula y se guarda al vender, así cambiar el porcentaje después no
 * cambia lo ya ganado.
 */
export function calcularComision(total: number, comisionCentesimas: number): number {
  return dividirRedondeado(total * comisionCentesimas, 10_000);
}

// ── Comisión por rangos de venta ──────────────────────────────────────────────

/** Máximo de rangos de comisión por negocio. */
export const MAX_RANGOS_COMISION = 20;

/**
 * Un rango: desde cuánto vendido en el período (centavos, inclusive) se gana ese porcentaje. El
 * rango llega hasta justo antes del siguiente "desde"; el último no tiene tope.
 */
export interface RangoComision {
  /** Centavos. */
  desde: number;
  /** Centésimas de punto (`500` = 5 %). */
  comisionPct: number;
}

const rangoComisionSchema = z.strictObject(
  {
    desde: z
      .number({ error: 'Escribe desde cuánto vendido aplica cada rango.' })
      .int('Usa centavos enteros.')
      .min(0, 'El monto de un rango no puede ser negativo.')
      .max(100_000_000_00, 'Ese monto es demasiado grande.'),
    comisionPorcentaje: comisionPorcentajeSchema,
  },
  { error: 'Hay un campo que no se puede usar aquí.' },
);

/**
 * `PUT /comisiones/rangos` (solo el dueño): reemplaza la tabla completa. Una lista vacía apaga
 * los rangos y vuelve a la comisión fija de cada vendedor.
 */
export const guardarRangosComisionSchema = z
  .strictObject(
    {
      rangos: z
        .array(rangoComisionSchema)
        .max(
          MAX_RANGOS_COMISION,
          `Usa como máximo ${String(MAX_RANGOS_COMISION)} rangos de comisión.`,
        ),
    },
    { error: 'Hay un campo que no se puede usar aquí.' },
  )
  .refine((v) => new Set(v.rangos.map((r) => r.desde)).size === v.rangos.length, {
    error: 'Dos rangos empiezan en el mismo monto. Cada rango tiene que empezar en otro monto.',
    path: ['rangos'],
  });
export type GuardarRangosComisionInput = z.input<typeof guardarRangosComisionSchema>;
export type GuardarRangosComision = z.output<typeof guardarRangosComisionSchema>;

/**
 * Porcentaje que toca según lo vendido: el del rango con el "desde" más alto que no pase de lo
 * vendido. Si lo vendido no llega al primer rango, 0. Los rangos pueden venir en cualquier orden.
 */
export function porcentajePorRangos(totalVendido: number, rangos: RangoComision[]): number {
  let elegido: RangoComision | null = null;
  for (const r of rangos) {
    if (r.desde <= totalVendido && (elegido === null || r.desde > elegido.desde)) elegido = r;
  }
  return elegido?.comisionPct ?? 0;
}

// ── Reporte ───────────────────────────────────────────────────────────────────

export interface VentasDeVendedor {
  /** `null`: ventas sin vendedor (las de antes de usar vendedores). */
  vendedorId: string | null;
  nombre: string;
  /**
   * Centésimas de punto. Con rangos: el porcentaje del rango que alcanzó en el período. Sin
   * rangos: su porcentaje fijo actual. `null` en la fila sin vendedor.
   */
  comisionPct: number | null;
  activo: boolean;
  cantidadVentas: number;
  /** Total cobrado de sus ventas completadas, en centavos. */
  totalVendido: number;
  /**
   * Con rangos: el porcentaje del rango sobre todo lo vendido en el período. Sin rangos: la suma
   * de la comisión de cada venta (con el porcentaje que tenía al vender).
   */
  comision: number;
}

/** `GET /reportes/vendedores?desde=&hasta=` (solo el dueño). Solo ventas completadas. */
export interface ReporteVendedores {
  desde: string;
  hasta: string;
  /** `RANGOS` si el negocio tiene rangos de comisión; si no, `FIJO` (el % de cada vendedor). */
  modo: 'RANGOS' | 'FIJO';
  /** La tabla de rangos usada (vacía en modo `FIJO`), ordenada por "desde". */
  rangos: RangoComision[];
  vendedores: VentasDeVendedor[];
  totales: { cantidadVentas: number; totalVendido: number; comision: number };
}
