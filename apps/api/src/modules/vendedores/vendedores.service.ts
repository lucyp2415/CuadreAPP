import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type ActualizarVendedor,
  type CrearVendedor,
  type GuardarRangosComision,
  porcentajeACentesimas,
  type RangoComision,
  type Vendedor,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';

const VENDEDOR_SELECT = {
  id: true,
  nombre: true,
  cedula: true,
  telefono: true,
  direccion: true,
  activo: true,
} as const;

export const vendedorNoEncontrado = () =>
  new AppException(
    HttpStatus.NOT_FOUND,
    'VENDEDOR_NO_ENCONTRADO',
    'No encontramos ese vendedor en tu negocio.',
  );

/**
 * Vendedores del negocio: nombre y datos personales (cédula, teléfono, dirección). El dueño los
 * maneja; el cajero solo ve los activos (para elegir quién atendió) y sin datos personales.
 */
@Injectable()
export class VendedoresService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(actual: UsuarioToken): Promise<Vendedor[]> {
    const esDueno = actual.rol === 'DUENO';
    const filas = await this.prisma.vendedor.findMany({
      where: { negocioId: actual.negocioId, ...(esDueno ? {} : { activo: true }) },
      select: VENDEDOR_SELECT,
      orderBy: [{ activo: 'desc' }, { nombre: 'asc' }],
    });
    // El cajero solo necesita el nombre para elegir quién atendió: sin datos personales.
    return esDueno
      ? filas
      : filas.map((v) => ({ ...v, cedula: null, telefono: null, direccion: null }));
  }

  crear(negocioId: string, datos: CrearVendedor): Promise<Vendedor> {
    return this.prisma.vendedor.create({
      data: { negocioId, ...datos },
      select: VENDEDOR_SELECT,
    });
  }

  async actualizar(negocioId: string, id: string, datos: ActualizarVendedor): Promise<Vendedor> {
    const { count } = await this.prisma.vendedor.updateMany({
      where: { id, negocioId },
      data: datos,
    });
    if (count === 0) throw vendedorNoEncontrado();
    return this.prisma.vendedor.findFirstOrThrow({
      where: { id, negocioId },
      select: VENDEDOR_SELECT,
    });
  }

  /** Tabla de comisión por rangos del negocio, ordenada por "desde" (vacía = sin rangos). */
  rangos(negocioId: string): Promise<RangoComision[]> {
    return this.prisma.rangoComision.findMany({
      where: { negocioId },
      select: { desde: true, comisionPct: true },
      orderBy: { desde: 'asc' },
    });
  }

  /** Reemplaza la tabla completa en una transacción (lista vacía = vuelve al % fijo). */
  async guardarRangos(
    actual: UsuarioToken,
    { rangos }: GuardarRangosComision,
  ): Promise<RangoComision[]> {
    const { negocioId, usuarioId } = actual;
    const filas = rangos.map((r) => ({
      negocioId,
      desde: r.desde,
      comisionPct: porcentajeACentesimas(r.comisionPorcentaje),
    }));
    await this.prisma.$transaction([
      this.prisma.rangoComision.deleteMany({ where: { negocioId } }),
      this.prisma.rangoComision.createMany({ data: filas }),
      this.prisma.auditoria.create({
        data: {
          negocioId,
          usuarioId,
          accion: 'CAMBIAR_RANGOS_COMISION',
          entidad: 'RangoComision',
          entidadId: negocioId,
          datos: { rangos: filas.map(({ desde, comisionPct }) => ({ desde, comisionPct })) },
        },
      }),
    ]);
    return this.rangos(negocioId);
  }
}
