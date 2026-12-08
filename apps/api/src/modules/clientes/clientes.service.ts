import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  ActualizarCliente,
  ClienteDatos,
  CrearCliente,
  EstadoCuenta,
  ListarClientes,
  MetodoDinero,
  MovimientoCuenta,
} from '@cuadre/shared';
import { AppException } from '../../common/errors/app.exception';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/** Cliente de Prisma o de una transacción interactiva. */
type Db = Pick<PrismaService, 'venta' | 'abono'> | Prisma.TransactionClient;

const CLIENTE_SELECT = {
  id: true,
  nombre: true,
  apellido: true,
  telefono: true,
  email: true,
  direccion: true,
  nota: true,
  cumpleanos: true,
  activo: true,
} as const;

export const clienteNoEncontrado = () =>
  new AppException(HttpStatus.NOT_FOUND, 'CLIENTE_NO_ENCONTRADO', 'No encontramos ese cliente.');

/**
 * Saldo de fiado por cliente: ventas FIADO no anuladas − abonos no anulados. Siempre derivado de los
 * movimientos, nunca guardado (sección 3). Sin `clienteIds`, calcula todos los del negocio.
 */
export async function saldosDeClientes(
  db: Db,
  negocioId: string,
  clienteIds?: string[],
): Promise<Map<string, number>> {
  const filtroCliente = clienteIds ? { clienteId: { in: clienteIds } } : {};
  const [fiados, abonos] = await Promise.all([
    db.venta.groupBy({
      by: ['clienteId'],
      where: { negocioId, metodoPago: 'FIADO', estado: 'COMPLETADA', ...filtroCliente },
      _sum: { total: true },
    }),
    db.abono.groupBy({
      by: ['clienteId'],
      where: { negocioId, anuladoEn: null, ...filtroCliente },
      _sum: { monto: true },
    }),
  ]);
  const saldos = new Map<string, number>();
  for (const f of fiados) {
    if (f.clienteId) saldos.set(f.clienteId, f._sum.total ?? 0);
  }
  for (const a of abonos) {
    saldos.set(a.clienteId, (saldos.get(a.clienteId) ?? 0) - (a._sum.monto ?? 0));
  }
  return saldos;
}

/** Movimiento del estado de cuenta antes de calcular el saldo acumulado. */
interface Evento {
  fecha: Date;
  delta: number;
  crear: (saldo: number) => MovimientoCuenta;
}

@Injectable()
export class ClientesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Clientes por nombre con su saldo: los activos o, con `inactivos`, solo los desactivados.
   * `deudores` deja solo los que deben (mayor saldo primero), activos o no: la deuda sigue.
   */
  async listar(
    negocioId: string,
    { buscar, deudores, inactivos }: ListarClientes,
  ): Promise<ClienteDatos[]> {
    const where: Prisma.ClienteWhereInput = { negocioId };
    if (inactivos) where.activo = false;
    else if (!deudores) where.activo = true;
    if (buscar) {
      const digitos = buscar.replace(/\D/g, '');
      where.OR = [
        { nombre: { contains: buscar, mode: 'insensitive' } },
        { apellido: { contains: buscar, mode: 'insensitive' } },
        { email: { contains: buscar, mode: 'insensitive' } },
        ...(digitos.length >= 3 ? [{ telefono: { contains: digitos } }] : []),
      ];
    }
    const [clientes, saldos] = await Promise.all([
      this.prisma.cliente.findMany({
        where,
        select: CLIENTE_SELECT,
        orderBy: [{ nombre: 'asc' }, { apellido: 'asc' }],
      }),
      saldosDeClientes(this.prisma, negocioId),
    ]);
    const conSaldo = clientes.map((c) => ({ ...c, saldo: saldos.get(c.id) ?? 0 }));
    if (!deudores) return conSaldo;
    return conSaldo.filter((c) => c.saldo > 0).sort((a, b) => b.saldo - a.saldo);
  }

  async obtener(negocioId: string, id: string): Promise<ClienteDatos> {
    const cliente = await this.prisma.cliente.findFirst({
      where: { id, negocioId },
      select: CLIENTE_SELECT,
    });
    if (!cliente) throw clienteNoEncontrado();
    const saldos = await saldosDeClientes(this.prisma, negocioId, [id]);
    return { ...cliente, saldo: saldos.get(id) ?? 0 };
  }

  async crear(negocioId: string, datos: CrearCliente): Promise<ClienteDatos> {
    const cliente = await this.prisma.cliente.create({
      data: {
        negocioId,
        nombre: datos.nombre,
        apellido: datos.apellido ?? null,
        telefono: datos.telefono ?? null,
        email: datos.email ?? null,
        direccion: datos.direccion ?? null,
        nota: datos.nota ?? null,
        cumpleanos: datos.cumpleanos ?? null,
      },
      select: CLIENTE_SELECT,
    });
    return { ...cliente, saldo: 0 };
  }

  async actualizar(negocioId: string, id: string, datos: ActualizarCliente): Promise<ClienteDatos> {
    const { count } = await this.prisma.cliente.updateMany({
      where: { id, negocioId },
      data: datos,
    });
    if (count === 0) throw clienteNoEncontrado();
    return this.obtener(negocioId, id);
  }

  /** Los clientes no se borran: se desactivan y conservan su historial y su saldo. */
  async desactivar(negocioId: string, id: string): Promise<void> {
    const { count } = await this.prisma.cliente.updateMany({
      where: { id, negocioId },
      data: { activo: false },
    });
    if (count === 0) throw clienteNoEncontrado();
  }

  /** Fiados y abonos del cliente en orden, con el saldo después de cada uno. */
  async estadoCuenta(negocioId: string, id: string): Promise<EstadoCuenta> {
    const cliente = await this.prisma.cliente.findFirst({
      where: { id, negocioId },
      select: CLIENTE_SELECT,
    });
    if (!cliente) throw clienteNoEncontrado();

    const [ventas, abonos] = await Promise.all([
      this.prisma.venta.findMany({
        where: { negocioId, clienteId: id, metodoPago: 'FIADO' },
        select: { id: true, numero: true, total: true, estado: true, creadaEn: true },
      }),
      this.prisma.abono.findMany({
        where: { negocioId, clienteId: id },
        select: {
          id: true,
          monto: true,
          metodoPago: true,
          creadoEn: true,
          anuladoEn: true,
          motivoAnulacion: true,
        },
      }),
    ]);

    const eventos: Evento[] = [
      ...ventas.map((v) => ({
        fecha: v.creadaEn,
        delta: v.estado === 'COMPLETADA' ? v.total : 0,
        crear: (saldo: number): MovimientoCuenta => ({
          tipo: 'FIADO',
          id: v.id,
          fecha: v.creadaEn.toISOString(),
          numero: v.numero,
          monto: v.total,
          estado: v.estado,
          saldo,
        }),
      })),
      ...abonos.map((a) => ({
        fecha: a.creadoEn,
        delta: a.anuladoEn ? 0 : -a.monto,
        crear: (saldo: number): MovimientoCuenta => ({
          tipo: 'ABONO',
          id: a.id,
          fecha: a.creadoEn.toISOString(),
          monto: a.monto,
          metodoPago: a.metodoPago as MetodoDinero,
          anulado: a.anuladoEn !== null,
          motivoAnulacion: a.motivoAnulacion,
          saldo,
        }),
      })),
    ].sort((a, b) => a.fecha.getTime() - b.fecha.getTime());

    let saldo = 0;
    const movimientos = eventos.map((e) => {
      saldo += e.delta;
      return e.crear(saldo);
    });
    const fiado = ventas.filter((v) => v.estado === 'COMPLETADA').reduce((s, v) => s + v.total, 0);
    const abonado = abonos.filter((a) => !a.anuladoEn).reduce((s, a) => s + a.monto, 0);

    return {
      cliente: { ...cliente, saldo: fiado - abonado },
      fiado,
      abonado,
      saldo: fiado - abonado,
      movimientos,
    };
  }
}
