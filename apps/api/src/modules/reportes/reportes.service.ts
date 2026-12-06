import { Injectable } from '@nestjs/common';
import {
  diasEntre,
  type GananciaEstimada,
  ORDEN_METODOS,
  type ProductosTop,
  type ProductosTopQuery,
  type RangoReporte,
  rangoUtcDeDias,
  type ReporteVendedores,
  calcularComision,
  porcentajePorRangos,
  type RangoComision,
  type ResumenReporte,
  type VentasDeVendedor,
  type VentasPorDia,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Reportes (sección 5). Todo sale de los movimientos guardados, filtrado por negocio y por el
 * rango de días: así las cifras son iguales a la suma de lo que lista Movimientos.
 */
@Injectable()
export class ReportesService {
  constructor(private readonly prisma: PrismaService) {}

  async resumen(actual: UsuarioToken, { desde, hasta }: RangoReporte): Promise<ResumenReporte> {
    const { negocioId } = actual;
    const { inicio, fin } = rangoUtcDeDias(desde, hasta);
    const enRango = { gte: inicio, lt: fin };

    const [completadas, porMetodo, anuladas, gastos] = await Promise.all([
      this.prisma.venta.aggregate({
        where: { negocioId, estado: 'COMPLETADA', creadaEn: enRango },
        _count: true,
        _sum: { total: true, subtotal: true, descuento: true },
      }),
      // Por método desde el reparto de cada venta: una combinada suma su parte a cada método.
      this.prisma.ventaPago.groupBy({
        by: ['metodo'],
        where: { negocioId, venta: { estado: 'COMPLETADA', creadaEn: enRango } },
        _count: { _all: true },
        _sum: { monto: true },
      }),
      this.prisma.venta.aggregate({
        where: { negocioId, estado: 'ANULADA', creadaEn: enRango },
        _count: true,
        _sum: { total: true },
      }),
      this.prisma.gasto.aggregate({
        where: { negocioId, creadoEn: enRango },
        _count: true,
        _sum: { monto: true },
      }),
    ]);

    const ventasTotal = completadas._sum.total ?? 0;
    const gastosTotal = gastos._sum.monto ?? 0;
    const ventasSinItbis = (completadas._sum.subtotal ?? 0) - (completadas._sum.descuento ?? 0);

    return {
      desde,
      hasta,
      ventas: { cantidad: completadas._count, total: ventasTotal },
      gastos: { cantidad: gastos._count, total: gastosTotal },
      balance: ventasTotal - gastosTotal,
      ventasPorMetodo: porMetodo
        .map((v) => ({ metodo: v.metodo, cantidad: v._count._all, total: v._sum.monto ?? 0 }))
        .sort((a, b) => ORDEN_METODOS.indexOf(a.metodo) - ORDEN_METODOS.indexOf(b.metodo)),
      anuladas: { cantidad: anuladas._count, total: anuladas._sum.total ?? 0 },
      // El cajero no ve la ganancia (sección 3: roles).
      ganancia:
        actual.rol === 'DUENO'
          ? await this.ganancia(negocioId, inicio, fin, ventasSinItbis, gastosTotal)
          : null,
    };
  }

  private async ganancia(
    negocioId: string,
    inicio: Date,
    fin: Date,
    ventasSinItbis: number,
    gastos: number,
  ): Promise<GananciaEstimada> {
    const [fila] = await this.prisma.$queryRaw<{ costo: bigint; sinCosto: bigint }[]>`
      SELECT
        COALESCE(SUM(vi.cantidad * vi."costoUnit"), 0)::bigint AS costo,
        COALESCE(SUM(CASE WHEN vi."costoUnit" IS NULL THEN vi.cantidad ELSE 0 END), 0)::bigint AS "sinCosto"
      FROM "VentaItem" vi
      JOIN "Venta" v ON v.id = vi."ventaId"
      WHERE v."negocioId" = ${negocioId} AND v.estado = 'COMPLETADA'
        AND v."creadaEn" >= ${inicio} AND v."creadaEn" < ${fin}`;
    const costoVendido = Number(fila?.costo ?? 0);
    return {
      ventasSinItbis,
      costoVendido,
      gastos,
      ganancia: ventasSinItbis - costoVendido - gastos,
      unidadesSinCosto: Number(fila?.sinCosto ?? 0),
    };
  }

  /** Los productos con más unidades vendidas (ventas completadas; la venta libre no cuenta). */
  async productosTop(
    negocioId: string,
    { desde, hasta, limite }: ProductosTopQuery,
  ): Promise<ProductosTop> {
    const { inicio, fin } = rangoUtcDeDias(desde, hasta);
    const filas = await this.prisma.$queryRaw<
      { productoId: string; nombre: string; cantidad: bigint; total: bigint }[]
    >`
      SELECT vi."productoId", p.nombre,
        SUM(vi.cantidad)::bigint AS cantidad, SUM(vi.total)::bigint AS total
      FROM "VentaItem" vi
      JOIN "Venta" v ON v.id = vi."ventaId"
      JOIN "Producto" p ON p.id = vi."productoId" AND p."negocioId" = v."negocioId"
      WHERE v."negocioId" = ${negocioId} AND v.estado = 'COMPLETADA'
        AND v."creadaEn" >= ${inicio} AND v."creadaEn" < ${fin}
      GROUP BY vi."productoId", p.nombre
      ORDER BY cantidad DESC, total DESC, p.nombre
      LIMIT ${limite}`;
    return {
      productos: filas.map((f) => ({
        productoId: f.productoId,
        nombre: f.nombre,
        cantidad: Number(f.cantidad),
        total: Number(f.total),
      })),
    };
  }

  /**
   * Lo vendido por cada vendedor y su comisión (ventas completadas del rango). Si el negocio tiene
   * rangos de comisión, cada vendedor gana el % del rango que alcanzó con lo vendido en el período,
   * sobre todo lo vendido. Si no, es la suma de lo guardado en cada venta, con el porcentaje que
   * tenía al vender. Salen todos los
   * vendedores activos (aunque no hayan vendido), los inactivos con ventas en el rango, y una
   * fila "Sin vendedor" si hubo ventas sin elegir quién atendió.
   */
  async vendedores(negocioId: string, { desde, hasta }: RangoReporte): Promise<ReporteVendedores> {
    const { inicio, fin } = rangoUtcDeDias(desde, hasta);
    const [grupos, vendedores, rangosFilas] = await Promise.all([
      this.prisma.venta.groupBy({
        by: ['vendedorId'],
        where: { negocioId, estado: 'COMPLETADA', creadaEn: { gte: inicio, lt: fin } },
        _count: { _all: true },
        _sum: { total: true, comision: true },
      }),
      this.prisma.vendedor.findMany({
        where: { negocioId },
        select: { id: true, nombre: true, comisionPct: true, activo: true },
        orderBy: { nombre: 'asc' },
      }),
      this.prisma.rangoComision.findMany({
        where: { negocioId },
        select: { desde: true, comisionPct: true },
        orderBy: { desde: 'asc' },
      }),
    ]);
    const rangos: RangoComision[] = rangosFilas;
    const porRangos = rangos.length > 0;
    const deVendedor = new Map(grupos.map((g) => [g.vendedorId, g]));
    const fila = (
      g: (typeof grupos)[number] | undefined,
    ): Pick<VentasDeVendedor, 'cantidadVentas' | 'totalVendido' | 'comision'> => ({
      cantidadVentas: g?._count._all ?? 0,
      totalVendido: g?._sum.total ?? 0,
      comision: g?._sum.comision ?? 0,
    });

    const filas: VentasDeVendedor[] = vendedores
      .filter((v) => v.activo || deVendedor.has(v.id))
      .map((v) => {
        const datos = fila(deVendedor.get(v.id));
        if (!porRangos) {
          return {
            vendedorId: v.id,
            nombre: v.nombre,
            comisionPct: v.comisionPct,
            activo: v.activo,
            ...datos,
          };
        }
        const pct = porcentajePorRangos(datos.totalVendido, rangos);
        return {
          vendedorId: v.id,
          nombre: v.nombre,
          comisionPct: pct,
          activo: v.activo,
          ...datos,
          comision: calcularComision(datos.totalVendido, pct),
        };
      })
      .sort((a, b) => b.totalVendido - a.totalVendido || a.nombre.localeCompare(b.nombre, 'es'));
    const sinVendedor = deVendedor.get(null);
    if (sinVendedor) {
      filas.push({
        vendedorId: null,
        nombre: 'Sin vendedor',
        comisionPct: null,
        activo: true,
        ...fila(sinVendedor),
        comision: 0,
      });
    }

    return {
      desde,
      hasta,
      modo: porRangos ? 'RANGOS' : 'FIJO',
      rangos,
      vendedores: filas,
      totales: {
        cantidadVentas: filas.reduce((s, f) => s + f.cantidadVentas, 0),
        totalVendido: filas.reduce((s, f) => s + f.totalVendido, 0),
        comision: filas.reduce((s, f) => s + f.comision, 0),
      },
    };
  }

  /** Ventas y gastos de cada día del rango (los días sin movimientos van en cero). */
  async ventasPorDia(negocioId: string, { desde, hasta }: RangoReporte): Promise<VentasPorDia> {
    const { inicio, fin } = rangoUtcDeDias(desde, hasta);
    const [ventas, gastos] = await Promise.all([
      // Día de Santo Domingo de una columna en UTC: RD es UTC−4 todo el año, igual que
      // rangoUtcDeDias, así que los días cuadran con Movimientos.
      this.prisma.$queryRaw<{ dia: string; cantidad: bigint; total: bigint }[]>`
        SELECT to_char("creadaEn" - interval '4 hours', 'YYYY-MM-DD') AS dia,
          COUNT(*)::bigint AS cantidad, SUM(total)::bigint AS total
        FROM "Venta"
        WHERE "negocioId" = ${negocioId} AND estado = 'COMPLETADA'
          AND "creadaEn" >= ${inicio} AND "creadaEn" < ${fin}
        GROUP BY 1`,
      this.prisma.$queryRaw<{ dia: string; total: bigint }[]>`
        SELECT to_char("creadoEn" - interval '4 hours', 'YYYY-MM-DD') AS dia,
          SUM(monto)::bigint AS total
        FROM "Gasto"
        WHERE "negocioId" = ${negocioId} AND "creadoEn" >= ${inicio} AND "creadoEn" < ${fin}
        GROUP BY 1`,
    ]);
    const ventasDe = new Map(ventas.map((v) => [v.dia, v]));
    const gastosDe = new Map(gastos.map((g) => [g.dia, Number(g.total)]));
    return {
      dias: diasEntre(desde, hasta).map((dia) => ({
        dia,
        ventas: Number(ventasDe.get(dia)?.total ?? 0),
        cantidadVentas: Number(ventasDe.get(dia)?.cantidad ?? 0),
        gastos: gastosDe.get(dia) ?? 0,
      })),
    };
  }
}
