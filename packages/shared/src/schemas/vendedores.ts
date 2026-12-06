import { z } from 'zod';
import { dividirRedondeado } from '../money';
import { telefonoSchema } from './clientes';
import { textoOpcional, textoRequerido } from './comunes';

/**
 * Vendedores: una lista de personas del negocio (no son cuentas, no entran a Cuadre). Quien cobra
 * elige en cada venta quién atendió. La comisión sale de los rangos de comisión del negocio.
 */

/** Porcentaje de comisión: de 0 a 100, con hasta dos decimales (como el descuento). */
export const comisionPorcentajeSchema = z
  .number({ error: 'Escribe el porcentaje de comisión.' })
  .min(0, 'La comisión no puede ser negativa.')
  .max(100, 'La comisión no puede pasar de 100 %.')
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, {
    error: 'Usa como máximo dos decimales en la comisión.',
  });

/** Cédula dominicana: 11 dígitos (acepta guiones y espacios). Se guarda solo con los dígitos. */
export const MENSAJE_CEDULA = 'La cédula lleva 11 dígitos, como 001-1234567-8.';

export const cedulaSchema = z
  .string()
  .trim()
  .transform((valor, ctx) => {
    const digitos = valor.replace(/[\s-]/g, '');
    if (digitos === '') return null;
    if (!/^\d{11}$/.test(digitos)) {
      ctx.addIssue({ code: 'custom', message: MENSAJE_CEDULA });
      return z.NEVER;
    }
    return digitos;
  })
  .nullable()
  .optional();

/** `00112345678` → `001-1234567-8`. */
export function formatCedula(cedula: string): string {
  return cedula.replace(/^(\d{3})(\d{7})(\d)$/, '$1-$2-$3');
}

/**
 * `POST /vendedores` (solo el dueño). Solo el nombre es obligatorio. La comisión no va aquí: sale
 * de los rangos de comisión del negocio.
 */
export const crearVendedorSchema = z.strictObject(
  {
    nombre: textoRequerido('Escribe el nombre.', 80),
    cedula: cedulaSchema,
    telefono: telefonoSchema,
    direccion: textoOpcional(200),
  },
  { error: 'Hay un campo que no se puede usar aquí.' },
);
export type CrearVendedorInput = z.input<typeof crearVendedorSchema>;
export type CrearVendedor = z.output<typeof crearVendedorSchema>;

/** `PATCH /vendedores/:id` (solo el dueño). Solo cambia lo que se envía. */
export const actualizarVendedorSchema = z.strictObject(
  {
    nombre: textoRequerido('Escribe el nombre.', 80).optional(),
    cedula: cedulaSchema,
    telefono: telefonoSchema,
    direccion: textoOpcional(200),
    activo: z.boolean({ error: 'Indica sí o no.' }).optional(),
  },
  { error: 'Hay un campo que no se puede cambiar aquí.' },
);
export type ActualizarVendedorInput = z.input<typeof actualizarVendedorSchema>;
export type ActualizarVendedor = z.output<typeof actualizarVendedorSchema>;

export interface Vendedor {
  id: string;
  nombre: string;
  /** Datos personales: solo los ve el dueño (`null` para el cajero o si no se pusieron). */
  cedula: string | null;
  telefono: string | null;
  direccion: string | null;
  activo: boolean;
}

/** Comisión: el porcentaje sobre lo cobrado (con ITBIS si lo lleva), redondeado al centavo. */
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
 * los rangos (sin rangos no se calcula comisión).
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
   * Centésimas de punto: el porcentaje del rango que alcanzó en el período. `null` sin rangos y
   * en la fila sin vendedor.
   */
  comisionPct: number | null;
  activo: boolean;
  cantidadVentas: number;
  /** Total cobrado de sus ventas completadas, en centavos. */
  totalVendido: number;
  /** El porcentaje del rango sobre todo lo vendido en el período; 0 si no hay rangos. */
  comision: number;
}

/** `GET /reportes/vendedores?desde=&hasta=` (solo el dueño). Solo ventas completadas. */
export interface ReporteVendedores {
  desde: string;
  hasta: string;
  /** `RANGOS` si el negocio tiene rangos de comisión; si no, `SIN_RANGOS` (comisión 0). */
  modo: 'RANGOS' | 'SIN_RANGOS';
  /** La tabla de rangos usada (vacía sin rangos), ordenada por "desde". */
  rangos: RangoComision[];
  vendedores: VentasDeVendedor[];
  totales: { cantidadVentas: number; totalVendido: number; comision: number };
}
