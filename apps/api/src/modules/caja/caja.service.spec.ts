import { AppException } from '../../common/errors/app.exception';
import type { PrismaService } from '../../prisma/prisma.service';
import { CajaService } from './caja.service';

const CAJERO = { usuarioId: 'usr-2', negocioId: 'neg-1', rol: 'CAJERO' as const };

const FILA = {
  id: 'caja-1',
  estado: 'CERRADA',
  montoInicial: 100000,
  abiertaEn: new Date('2026-12-05T12:00:00Z'),
  cerradaEn: new Date('2026-12-05T22:00:00Z'),
  efectivoEsperado: 335000,
  efectivoContado: 330000,
  diferencia: -5000,
  abiertaPor: { id: 'usr-1', nombre: 'Rosa' },
  cerradaPor: { id: 'usr-2', nombre: 'Juan' },
};

function crear() {
  const db = {
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'caja-1', montoInicial: 100000 }]),
    // Reparto por método: incluye una venta combinada (parte en efectivo y parte con tarjeta).
    ventaPago: {
      groupBy: jest.fn().mockResolvedValue([
        { metodo: 'TARJETA', _count: { _all: 1 }, _sum: { monto: 80000 } },
        { metodo: 'EFECTIVO', _count: { _all: 3 }, _sum: { monto: 250000 } },
      ]),
    },
    venta: {
      aggregate: jest.fn().mockResolvedValue({ _count: 3, _sum: { total: 330000 } }),
    },
    abono: {
      groupBy: jest
        .fn()
        .mockResolvedValue([
          { metodoPago: 'EFECTIVO', _count: { _all: 1 }, _sum: { monto: 30000 } },
        ]),
    },
    gasto: {
      groupBy: jest.fn().mockResolvedValue([
        { metodoPago: 'EFECTIVO', _count: { _all: 2 }, _sum: { monto: 45000 } },
        { metodoPago: 'TRANSFERENCIA', _count: { _all: 1 }, _sum: { monto: 99999 } },
      ]),
    },
    sesionCaja: {
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn().mockResolvedValue({ ...FILA, estado: 'ABIERTA', cerradaEn: null }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findFirstOrThrow: jest.fn().mockResolvedValue(FILA),
    },
  };
  const prisma = {
    ...db,
    $transaction: jest.fn((fn: (tx: typeof db) => Promise<unknown>) => fn(db)),
  };
  return { db, service: new CajaService(prisma as unknown as PrismaService) };
}

describe('CajaService', () => {
  it('al cerrar guarda esperado, contado y diferencia (contado − esperado)', async () => {
    const { db, service } = crear();
    const caja = await service.cerrar(CAJERO, { efectivoContado: 330000 });

    // 100000 + 250000 + 30000 − 45000. Tarjeta y transferencia no entran a la caja.
    expect(db.sesionCaja.updateMany).toHaveBeenCalledWith({
      where: { id: 'caja-1', negocioId: 'neg-1', estado: 'ABIERTA' },
      data: expect.objectContaining({
        estado: 'CERRADA',
        cerradaPorId: 'usr-2',
        efectivoEsperado: 335000,
        efectivoContado: 330000,
        diferencia: -5000,
      }) as unknown,
    });
    expect(caja.resumen).toMatchObject({
      ventasEfectivo: 250000,
      abonosEfectivo: 30000,
      gastosEfectivo: 45000,
      efectivoEsperado: 335000,
      cantidadGastos: 3,
      cantidadVentas: 3,
      totalVentas: 330000,
      totalGastos: 144999,
    });
    expect(caja.resumen.ventas.map((v) => v.metodo)).toEqual(['EFECTIVO', 'TARJETA']);
    // Solo cuenta lo de esta caja y del negocio, sin ventas anuladas.
    expect(db.ventaPago.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { negocioId: 'neg-1', venta: { sesionCajaId: 'caja-1', estado: 'COMPLETADA' } },
      }),
    );
  });

  it('no cierra si no hay caja abierta', async () => {
    const { db, service } = crear();
    db.$queryRaw.mockResolvedValue([]);
    await expect(service.cerrar(CAJERO, { efectivoContado: 0 })).rejects.toMatchObject({
      code: 'CAJA_NO_ABIERTA',
    });
    expect(db.sesionCaja.updateMany).not.toHaveBeenCalled();
  });

  it('no abre otra caja si ya hay una abierta', async () => {
    const { db, service } = crear();
    db.sesionCaja.count.mockResolvedValue(1);
    await expect(service.abrir(CAJERO, { montoInicial: 0 })).rejects.toBeInstanceOf(AppException);
    expect(db.sesionCaja.create).not.toHaveBeenCalled();
  });

  it('traduce la carrera de dos aperturas simultáneas (índice único) a CAJA_YA_ABIERTA', async () => {
    const { db, service } = crear();
    db.sesionCaja.create.mockRejectedValue(Object.assign(new Error('único'), { code: 'P2002' }));
    await expect(service.abrir(CAJERO, { montoInicial: 50000 })).rejects.toMatchObject({
      code: 'CAJA_YA_ABIERTA',
    });
  });
});
