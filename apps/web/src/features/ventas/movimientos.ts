import type { GastoDatos, VentaResumen } from '@cuadre/shared';

export type Movimiento =
  | { tipo: 'venta'; fecha: string; venta: VentaResumen }
  | { tipo: 'gasto'; fecha: string; gasto: GastoDatos };

/** Ventas y gastos juntos, del más reciente al más viejo. */
export function juntarMovimientos(
  ventas: VentaResumen[] = [],
  gastos: GastoDatos[] = [],
): Movimiento[] {
  return [
    ...ventas.map((v) => ({ tipo: 'venta' as const, fecha: v.creadaEn, venta: v })),
    ...gastos.map((g) => ({ tipo: 'gasto' as const, fecha: g.creadoEn, gasto: g })),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha));
}
