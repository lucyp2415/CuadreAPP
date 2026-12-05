import { AppException } from '../../common/errors/app.exception';
import type { PrismaService } from '../../prisma/prisma.service';
import { ClientesService, saldosDeClientes } from '../clientes/clientes.service';
import { FiadoService } from './fiado.service';

const DUENO = { usuarioId: 'usr-1', negocioId: 'neg-1', rol: 'DUENO' as const };

function db(fiado: number, abonado: number) {
  return {
    venta: {
      groupBy: jest.fn().mockResolvedValue([{ clienteId: 'cli-1', _sum: { total: fiado } }]),
    },
    abono: {
      groupBy: jest.fn().mockResolvedValue([{ clienteId: 'cli-1', _sum: { monto: abonado } }]),
      create: jest.fn((args: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'ab-1', ...args.data, creadoEn: new Date() }),
      ),
    },
    // La fila del cliente; la consulta de la caja abierta no encuentra ninguna.
    $queryRaw: jest.fn((sql: TemplateStringsArray) =>
      Promise.resolve(sql.join('').includes('SesionCaja') ? [] : [{ nombre: 'Rosa' }]),
    ),
  };
}

function crear(fiado: number, abonado: number) {
  const tx = db(fiado, abonado);
  const prisma = { $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)) };
  const service = new FiadoService(
    prisma as unknown as PrismaService,
    new ClientesService(prisma as unknown as PrismaService),
  );
  return { service, tx };
}

async function codigoDe(promesa: Promise<unknown>) {
  try {
    await promesa;
    return undefined;
  } catch (error) {
    return error instanceof AppException ? error.code : 'OTRO';
  }
}

describe('saldosDeClientes', () => {
  it('solo cuenta ventas FIADO completadas y resta los abonos', async () => {
    const d = db(80000, 20000);
    const saldos = await saldosDeClientes(d as never, 'neg-1', ['cli-1']);
    expect(saldos.get('cli-1')).toBe(60000);
    expect(d.venta.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          negocioId: 'neg-1',
          metodoPago: 'FIADO',
          estado: 'COMPLETADA',
          clienteId: { in: ['cli-1'] },
        },
      }),
    );
  });
});

describe('FiadoService.abonar', () => {
  it('registra el abono y responde el saldo que queda', async () => {
    const { service, tx } = crear(50000, 10000);
    const res = await service.abonar(DUENO, {
      clienteId: 'cli-1',
      monto: 15000,
      metodoPago: 'EFECTIVO',
    });
    expect(res.saldo).toBe(25000);
    expect(tx.abono.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ negocioId: 'neg-1', monto: 15000 }) as unknown,
      }),
    );
  });

  it('no deja abonar más de lo que debe', async () => {
    const { service, tx } = crear(5000, 0);
    expect(
      await codigoDe(
        service.abonar(DUENO, { clienteId: 'cli-1', monto: 5001, metodoPago: 'TARJETA' }),
      ),
    ).toBe('ABONO_MAYOR_QUE_SALDO');
    expect(tx.abono.create).not.toHaveBeenCalled();
  });

  it('un cliente de otro negocio no aparece', async () => {
    const { service, tx } = crear(5000, 0);
    tx.$queryRaw.mockResolvedValue([]);
    expect(
      await codigoDe(
        service.abonar(DUENO, { clienteId: 'ajeno', monto: 100, metodoPago: 'EFECTIVO' }),
      ),
    ).toBe('CLIENTE_NO_ENCONTRADO');
  });
});
