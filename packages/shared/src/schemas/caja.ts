import { z } from 'zod';
import type { MetodoPago } from '../enums';
import { centavosSchema } from './productos';

// ── Entradas ──────────────────────────────────────────────────────────────────

/** `POST /caja/abrir`: con cuánto efectivo empieza la caja (puede ser 0). */
export const abrirCajaSchema = z.object({
  montoInicial: centavosSchema('Escribe con cuánto efectivo abres la caja.'),
});
export type AbrirCaja = z.infer<typeof abrirCajaSchema>;

/** `POST /caja/cerrar`: el efectivo que hay en la caja, contado a mano. */
export const cerrarCajaSchema = z.object({
  efectivoContado: centavosSchema('Escribe cuánto efectivo contaste.'),
});
export type CerrarCaja = z.infer<typeof cerrarCajaSchema>;

/** `GET /caja/historial`: las últimas cajas cerradas; `antesDe` pide la página siguiente. */
export const historialCajaSchema = z.object({
  antesDe: z.iso.datetime({ error: 'Fecha inválida.' }).optional(),
  limite: z.coerce.number().int().min(1).max(100).default(30),
});
export type HistorialCaja = z.infer<typeof historialCajaSchema>;

// ── Cálculos ──────────────────────────────────────────────────────────────────

export interface MovimientosEfectivo {
  montoInicial: number;
  ventasEfectivo: number;
  abonosEfectivo: number;
  gastosEfectivo: number;
}

/** Efectivo que debe haber: inicial + ventas en efectivo + abonos en efectivo − gastos en efectivo. */
export function efectivoEsperado(m: MovimientosEfectivo): number {
  return m.montoInicial + m.ventasEfectivo + m.abonosEfectivo - m.gastosEfectivo;
}

export type ResultadoCuadre = 'CUADRADA' | 'SOBRANTE' | 'FALTANTE';

/** `diferencia = contado − esperado`: positiva sobra, negativa falta. */
export function resultadoCuadre(diferencia: number): ResultadoCuadre {
  if (diferencia === 0) return 'CUADRADA';
  return diferencia > 0 ? 'SOBRANTE' : 'FALTANTE';
}

// ── Respuestas ────────────────────────────────────────────────────────────────

export interface VentasPorMetodo {
  metodo: MetodoPago;
  cantidad: number;
  total: number;
}

/** Lo que pasó en la caja (sin ventas anuladas), calculado al momento. */
export interface ResumenCaja extends MovimientosEfectivo {
  efectivoEsperado: number;
  /**
   * Ventas completadas por método (las que no son efectivo no entran en la caja). Una venta
   * combinada aparece en cada uno de sus métodos con su parte.
   */
  ventas: VentasPorMetodo[];
  /** Ventas completadas de la caja (cada una una vez) y su total, de todos los métodos. */
  cantidadVentas: number;
  totalVentas: number;
  /** Gastos de la caja de todos los métodos (los que no son en efectivo no salen de la caja). */
  totalGastos: number;
  cantidadGastos: number;
  cantidadAbonos: number;
}

export interface CajaDatos {
  id: string;
  estado: 'ABIERTA' | 'CERRADA';
  montoInicial: number;
  abiertaEn: string;
  abiertaPor: { id: string; nombre: string };
  cerradaEn: string | null;
  cerradaPor: { id: string; nombre: string } | null;
  /** Guardados al cerrar; `null` mientras está abierta. */
  efectivoEsperado: number | null;
  efectivoContado: number | null;
  /** `contado − esperado`: positiva = sobrante, negativa = faltante. */
  diferencia: number | null;
}

export interface CajaConResumen extends CajaDatos {
  resumen: ResumenCaja;
}

/** `GET /caja/actual`: la caja abierta con su resumen en vivo, o `null`. */
export interface CajaActual {
  caja: CajaConResumen | null;
}

export interface ListaCajas {
  cajas: CajaDatos[];
  /** Para pedir la página siguiente (`antesDe`); `null` si no hay más. */
  siguiente: string | null;
}
