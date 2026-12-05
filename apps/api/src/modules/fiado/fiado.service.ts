import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type AbonoDatos,
  type AbonoRespuesta,
  type AnularAbono,
  type CrearAbono,
  formatRD,
  type ListaDeudores,
  type MetodoDinero,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { cajaAbiertaId } from '../caja/caja-abierta';
import {
  ClientesService,
  clienteNoEncontrado,
  saldosDeClientes,
} from '../clientes/clientes.service';

const ABONO_SELECT = {
  id: true,
  clienteId: true,
  monto: true,
  metodoPago: true,
  creadoEn: true,
} as const;

function aAbonoDatos(a: {
  id: string;
  clienteId: string;
  monto: number;
  metodoPago: string;
  creadoEn: Date;
}): AbonoDatos {
  return {
    id: a.id,
    clienteId: a.clienteId,
    monto: a.monto,
    metodoPago: a.metodoPago as MetodoDinero,
    creadoEn: a.creadoEn.toISOString(),
  };
}

@Injectable()
export class FiadoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clientes: ClientesService,
  ) {}

  /** Clientes que deben, del que más debe al que menos, y el total por cobrar. */
  async deudores(negocioId: string): Promise<ListaDeudores> {
    const deudores = await this.clientes.listar(negocioId, { deudores: true });
    return { deudores, total: deudores.reduce((s, c) => s + c.saldo, 0) };
  }

  /**
   * Registra un abono. Bloquea la fila del cliente para que dos abonos a la vez no pasen
   * del saldo; el abono no puede ser mayor que lo que debe.
   */
  async abonar(actual: UsuarioToken, datos: CrearAbono): Promise<AbonoRespuesta> {
    const { negocioId } = actual;
    return this.prisma.$transaction(async (tx) => {
      const [cliente] = await tx.$queryRaw<{ nombre: string }[]>`
        SELECT nombre FROM "Cliente" WHERE id = ${datos.clienteId} AND "negocioId" = ${negocioId} FOR UPDATE`;
      if (!cliente) throw clienteNoEncontrado();

      const saldo =
        (await saldosDeClientes(tx, negocioId, [datos.clienteId])).get(datos.clienteId) ?? 0;
      if (saldo <= 0) {
        throw new AppException(
          HttpStatus.CONFLICT,
          'SIN_DEUDA',
          `${cliente.nombre} no tiene fiado pendiente.`,
        );
      }
      if (datos.monto > saldo) {
        throw new AppException(
          HttpStatus.CONFLICT,
          'ABONO_MAYOR_QUE_SALDO',
          `${cliente.nombre} debe ${formatRD(saldo)}. El abono no puede ser mayor.`,
        );
      }

      const cajaId = await cajaAbiertaId(tx, negocioId);
      const abono = await tx.abono.create({
        data: {
          negocioId,
          clienteId: datos.clienteId,
          monto: datos.monto,
          metodoPago: datos.metodoPago,
          sesionCajaId: cajaId,
        },
        select: ABONO_SELECT,
      });
      return {
        abono: aAbonoDatos(abono),
        saldo: saldo - datos.monto,
      };
    });
  }

  /**
   * Anula un abono (solo el dueño): se conserva con su motivo, pero deja de bajar el saldo y
   * de contar en la caja abierta. Una caja ya cerrada guarda su cuadre tal como estaba.
   */
  async anularAbono(
    actual: UsuarioToken,
    id: string,
    { motivo }: AnularAbono,
  ): Promise<AbonoRespuesta> {
    const { negocioId, usuarioId } = actual;
    return this.prisma.$transaction(async (tx) => {
      const abono = await tx.abono.findFirst({
        where: { id, negocioId },
        select: { ...ABONO_SELECT, anuladoEn: true, cliente: { select: { nombre: true } } },
      });
      if (!abono) {
        throw new AppException(
          HttpStatus.NOT_FOUND,
          'ABONO_NO_ENCONTRADO',
          'No encontramos ese abono.',
        );
      }
      // Mismo bloqueo que al abonar, para que el saldo no se calcule a medias.
      await tx.$queryRaw`SELECT id FROM "Cliente" WHERE id = ${abono.clienteId} AND "negocioId" = ${negocioId} FOR UPDATE`;
      const { count } = await tx.abono.updateMany({
        where: { id, negocioId, anuladoEn: null },
        data: { anuladoEn: new Date(), motivoAnulacion: motivo },
      });
      if (count === 0) {
        throw new AppException(
          HttpStatus.CONFLICT,
          'ABONO_YA_ANULADO',
          'Ese abono ya estaba anulado.',
        );
      }
      await tx.auditoria.create({
        data: {
          negocioId,
          usuarioId,
          accion: 'ANULAR_ABONO',
          entidad: 'Abono',
          entidadId: id,
          datos: {
            motivo,
            cliente: abono.cliente.nombre,
            monto: abono.monto,
            metodoPago: abono.metodoPago,
            creadoEn: abono.creadoEn.toISOString(),
          },
        },
      });
      const saldo =
        (await saldosDeClientes(tx, negocioId, [abono.clienteId])).get(abono.clienteId) ?? 0;
      return { abono: aAbonoDatos(abono), saldo };
    });
  }
}
