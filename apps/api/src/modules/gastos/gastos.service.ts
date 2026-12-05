import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type ActualizarGasto,
  type CrearGasto,
  type GastoDatos,
  type ListaGastos,
  type ListarGastos,
  type MetodoDinero,
  rangoUtcDeDias,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { AppException } from '../../common/errors/app.exception';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const GASTO_SELECT = {
  id: true,
  concepto: true,
  categoria: true,
  monto: true,
  metodoPago: true,
  creadoEn: true,
  usuario: { select: { id: true, nombre: true } },
} as const;

type GastoFila = Prisma.GastoGetPayload<{ select: typeof GASTO_SELECT }>;

function aDatos(g: GastoFila): GastoDatos {
  return { ...g, metodoPago: g.metodoPago as MetodoDinero, creadoEn: g.creadoEn.toISOString() };
}

const gastoNoEncontrado = () =>
  new AppException(HttpStatus.NOT_FOUND, 'GASTO_NO_ENCONTRADO', 'No encontramos ese gasto.');

@Injectable()
export class GastosService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(negocioId: string, query: ListarGastos): Promise<ListaGastos> {
    const { inicio, fin } = rangoUtcDeDias(query.desde, query.hasta);
    const where: Prisma.GastoWhereInput = {
      negocioId,
      creadoEn: { gte: inicio, lt: fin },
      ...(query.metodo ? { metodoPago: query.metodo } : {}),
    };
    const [gastos, resumen] = await this.prisma.$transaction([
      this.prisma.gasto.findMany({ where, select: GASTO_SELECT, orderBy: { creadoEn: 'desc' } }),
      this.prisma.gasto.aggregate({ where, _count: true, _sum: { monto: true } }),
    ]);
    return {
      gastos: gastos.map(aDatos),
      resumen: { cantidad: resumen._count, total: resumen._sum.monto ?? 0 },
    };
  }

  async obtener(negocioId: string, id: string): Promise<GastoDatos> {
    const gasto = await this.prisma.gasto.findFirst({
      where: { id, negocioId },
      select: GASTO_SELECT,
    });
    if (!gasto) throw gastoNoEncontrado();
    return aDatos(gasto);
  }

  /** Lo registra quien esté en el negocio; si hay caja abierta, queda en ella. */
  async crear(actual: UsuarioToken, datos: CrearGasto): Promise<GastoDatos> {
    const caja = await this.prisma.sesionCaja.findFirst({
      where: { negocioId: actual.negocioId, estado: 'ABIERTA' },
      select: { id: true },
    });
    const gasto = await this.prisma.gasto.create({
      data: {
        negocioId: actual.negocioId,
        usuarioId: actual.usuarioId,
        sesionCajaId: caja?.id ?? null,
        concepto: datos.concepto,
        categoria: datos.categoria ?? null,
        monto: datos.monto,
        metodoPago: datos.metodoPago,
      },
      select: GASTO_SELECT,
    });
    return aDatos(gasto);
  }

  /** Editar (solo el dueño): queda en la auditoría con los valores de antes. */
  async actualizar(actual: UsuarioToken, id: string, datos: ActualizarGasto): Promise<GastoDatos> {
    const { negocioId, usuarioId } = actual;
    const gasto = await this.prisma.$transaction(async (tx) => {
      const antes = await tx.gasto.findFirst({ where: { id, negocioId }, select: GASTO_SELECT });
      if (!antes) throw gastoNoEncontrado();
      await tx.gasto.updateMany({ where: { id, negocioId }, data: datos });
      await tx.auditoria.create({
        data: {
          negocioId,
          usuarioId,
          accion: 'EDITAR_GASTO',
          entidad: 'Gasto',
          entidadId: id,
          datos: {
            antes: {
              concepto: antes.concepto,
              categoria: antes.categoria,
              monto: antes.monto,
              metodoPago: antes.metodoPago,
            },
            cambios: datos,
          },
        },
      });
      return tx.gasto.findFirstOrThrow({ where: { id, negocioId }, select: GASTO_SELECT });
    });
    return aDatos(gasto);
  }

  /** Borrar (solo el dueño): se guarda una copia en la auditoría. */
  async eliminar(actual: UsuarioToken, id: string): Promise<void> {
    const { negocioId, usuarioId } = actual;
    await this.prisma.$transaction(async (tx) => {
      const gasto = await tx.gasto.findFirst({ where: { id, negocioId }, select: GASTO_SELECT });
      if (!gasto) throw gastoNoEncontrado();
      await tx.gasto.deleteMany({ where: { id, negocioId } });
      await tx.auditoria.create({
        data: {
          negocioId,
          usuarioId,
          accion: 'ELIMINAR_GASTO',
          entidad: 'Gasto',
          entidadId: id,
          datos: {
            concepto: gasto.concepto,
            categoria: gasto.categoria,
            monto: gasto.monto,
            metodoPago: gasto.metodoPago,
            creadoEn: gasto.creadoEn.toISOString(),
            registradoPor: gasto.usuario.nombre,
          },
        },
      });
    });
  }
}
