import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type AbrirCaja,
  type CajaActual,
  type CajaConResumen,
  type CajaDatos,
  type CerrarCaja,
  efectivoEsperado,
  type HistorialCaja,
  type ListaCajas,
  type MetodoPago,
  type ResumenCaja,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { AppException } from '../../common/errors/app.exception';
import { esViolacionUnica } from '../../common/errors/prisma-errores';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

type Db = Prisma.TransactionClient;

const CAJA_SELECT = {
  id: true,
  estado: true,
  montoInicial: true,
  abiertaEn: true,
  cerradaEn: true,
  efectivoEsperado: true,
  efectivoContado: true,
  diferencia: true,
  abiertaPor: { select: { id: true, nombre: true } },
  cerradaPor: { select: { id: true, nombre: true } },
} as const;

type CajaFila = Prisma.SesionCajaGetPayload<{ select: typeof CAJA_SELECT }>;

function aDatos(c: CajaFila): CajaDatos {
  return {
    ...c,
    abiertaEn: c.abiertaEn.toISOString(),
    cerradaEn: c.cerradaEn?.toISOString() ?? null,
  };
}

const cajaYaAbierta = () =>
  new AppException(
    HttpStatus.CONFLICT,
    'CAJA_YA_ABIERTA',
    'Ya hay una caja abierta. Ciérrala antes de abrir otra.',
  );

const ORDEN_METODOS: MetodoPago[] = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'FIADO'];

/** Lo que entró y salió de la caja, desde los movimientos ligados a ella. */
async function calcularResumen(
  db: Db,
  negocioId: string,
  cajaId: string,
  montoInicial: number,
): Promise<ResumenCaja> {
  const deLaCaja = { negocioId, sesionCajaId: cajaId };
  const [ventas, abonos, gastos] = await Promise.all([
    db.venta.groupBy({
      by: ['metodoPago'],
      where: { ...deLaCaja, estado: 'COMPLETADA' },
      _count: { _all: true },
      _sum: { total: true },
    }),
    db.abono.groupBy({
      by: ['metodoPago'],
      where: { ...deLaCaja, anuladoEn: null },
      _count: { _all: true },
      _sum: { monto: true },
    }),
    db.gasto.groupBy({
      by: ['metodoPago'],
      where: deLaCaja,
      _count: { _all: true },
      _sum: { monto: true },
    }),
  ]);
  const efectivo = (filas: { metodoPago: MetodoPago; _sum: { monto: number | null } }[]) =>
    filas.find((f) => f.metodoPago === 'EFECTIVO')?._sum.monto ?? 0;
  const movimientos = {
    montoInicial,
    ventasEfectivo: ventas.find((v) => v.metodoPago === 'EFECTIVO')?._sum.total ?? 0,
    abonosEfectivo: efectivo(abonos),
    gastosEfectivo: efectivo(gastos),
  };
  return {
    ...movimientos,
    efectivoEsperado: efectivoEsperado(movimientos),
    ventas: ventas
      .map((v) => ({ metodo: v.metodoPago, cantidad: v._count._all, total: v._sum.total ?? 0 }))
      .sort((a, b) => ORDEN_METODOS.indexOf(a.metodo) - ORDEN_METODOS.indexOf(b.metodo)),
    cantidadAbonos: abonos.reduce((n, a) => n + a._count._all, 0),
    cantidadGastos: gastos.reduce((n, g) => n + g._count._all, 0),
  };
}

@Injectable()
export class CajaService {
  constructor(private readonly prisma: PrismaService) {}

  /** La caja abierta con su resumen en vivo, o `null`. */
  async actual(negocioId: string): Promise<CajaActual> {
    const caja = await this.prisma.sesionCaja.findFirst({
      where: { negocioId, estado: 'ABIERTA' },
      select: CAJA_SELECT,
    });
    if (!caja) return { caja: null };
    const resumen = await calcularResumen(this.prisma, negocioId, caja.id, caja.montoInicial);
    return { caja: { ...aDatos(caja), resumen } };
  }

  /** Una sola caja abierta por negocio: lo garantiza un índice único parcial en la BD. */
  async abrir(actual: UsuarioToken, datos: AbrirCaja): Promise<CajaConResumen> {
    const { negocioId, usuarioId } = actual;
    const abierta = await this.prisma.sesionCaja.count({ where: { negocioId, estado: 'ABIERTA' } });
    if (abierta > 0) throw cajaYaAbierta();
    try {
      const caja = await this.prisma.sesionCaja.create({
        data: { negocioId, abiertaPorId: usuarioId, montoInicial: datos.montoInicial },
        select: CAJA_SELECT,
      });
      return {
        ...aDatos(caja),
        resumen: await calcularResumen(this.prisma, negocioId, caja.id, caja.montoInicial),
      };
    } catch (error) {
      // Dos personas abriendo a la vez: la segunda choca con el índice único.
      if (esViolacionUnica(error)) throw cajaYaAbierta();
      throw error;
    }
  }

  /**
   * Cierra con el efectivo contado y guarda esperado, contado y diferencia (contado − esperado).
   * La fila de la caja se toma con `FOR UPDATE`: los movimientos que se están registrando terminan
   * antes (y cuentan) o, si llegan después, ya no la encuentran abierta.
   */
  async cerrar(actual: UsuarioToken, datos: CerrarCaja): Promise<CajaConResumen> {
    const { negocioId, usuarioId } = actual;
    return this.prisma.$transaction(async (tx) => {
      const [abierta] = await tx.$queryRaw<{ id: string; montoInicial: number }[]>`
        SELECT id, "montoInicial" FROM "SesionCaja"
        WHERE "negocioId" = ${negocioId} AND estado = 'ABIERTA'
        FOR UPDATE`;
      if (!abierta) {
        throw new AppException(
          HttpStatus.CONFLICT,
          'CAJA_NO_ABIERTA',
          'No hay una caja abierta para cerrar.',
        );
      }
      const resumen = await calcularResumen(tx, negocioId, abierta.id, abierta.montoInicial);
      await tx.sesionCaja.updateMany({
        where: { id: abierta.id, negocioId, estado: 'ABIERTA' },
        data: {
          estado: 'CERRADA',
          cerradaPorId: usuarioId,
          cerradaEn: new Date(),
          efectivoEsperado: resumen.efectivoEsperado,
          efectivoContado: datos.efectivoContado,
          diferencia: datos.efectivoContado - resumen.efectivoEsperado,
        },
      });
      const caja = await tx.sesionCaja.findFirstOrThrow({
        where: { id: abierta.id, negocioId },
        select: CAJA_SELECT,
      });
      return { ...aDatos(caja), resumen };
    });
  }

  /** Cajas cerradas, de la más reciente a la más vieja. */
  async historial(negocioId: string, { antesDe, limite }: HistorialCaja): Promise<ListaCajas> {
    const filas = await this.prisma.sesionCaja.findMany({
      where: {
        negocioId,
        estado: 'CERRADA',
        ...(antesDe ? { cerradaEn: { lt: new Date(antesDe) } } : {}),
      },
      select: CAJA_SELECT,
      orderBy: { cerradaEn: 'desc' },
      take: limite + 1,
    });
    const cajas = filas.slice(0, limite).map(aDatos);
    const hayMas = filas.length > limite;
    return { cajas, siguiente: hayMas ? (cajas.at(-1)?.cerradaEn ?? null) : null };
  }
}
