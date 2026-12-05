import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type AbonoRespuesta,
  type CrearAbono,
  formatRD,
  type ListaDeudores,
  type MetodoDinero,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ClientesService,
  clienteNoEncontrado,
  saldosDeClientes,
} from '../clientes/clientes.service';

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

      const caja = await tx.sesionCaja.findFirst({
        where: { negocioId, estado: 'ABIERTA' },
        select: { id: true },
      });
      const abono = await tx.abono.create({
        data: {
          negocioId,
          clienteId: datos.clienteId,
          monto: datos.monto,
          metodoPago: datos.metodoPago,
          sesionCajaId: caja?.id ?? null,
        },
        select: { id: true, clienteId: true, monto: true, metodoPago: true, creadoEn: true },
      });
      return {
        abono: {
          ...abono,
          metodoPago: abono.metodoPago as MetodoDinero,
          creadoEn: abono.creadoEn.toISOString(),
        },
        saldo: saldo - datos.monto,
      };
    });
  }
}
