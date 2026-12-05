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

// ── Reporte ───────────────────────────────────────────────────────────────────

export interface VentasDeVendedor {
  /** `null`: ventas sin vendedor (las de antes de usar vendedores). */
  vendedorId: string | null;
  nombre: string;
  /** Porcentaje actual (centésimas). `null` en la fila sin vendedor. */
  comisionPct: number | null;
  activo: boolean;
  cantidadVentas: number;
  /** Total cobrado de sus ventas completadas, en centavos. */
  totalVendido: number;
  /** Suma de la comisión de cada venta (con el porcentaje que tenía al vender). */
  comision: number;
}

/** `GET /reportes/vendedores?desde=&hasta=` (solo el dueño). Solo ventas completadas. */
export interface ReporteVendedores {
  desde: string;
  hasta: string;
  vendedores: VentasDeVendedor[];
  totales: { cantidadVentas: number; totalVendido: number; comision: number };
}
