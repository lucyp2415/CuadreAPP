import type { PrismaService } from '../../prisma/prisma.service';
import { ReportesService } from './reportes.service';

const DUENO = { usuarioId: 'usr-1', negocioId: 'neg-1', rol: 'DUENO' as const };
const CAJERO = { ...DUENO, usuarioId: 'usr-2', rol: 'CAJERO' as const };

function crear() {
  const prisma = {
    venta: {
      // Completadas (con su subtotal y descuento) y, aparte, las anuladas.
      aggregate: jest.fn((args: { where: { estado: string } }) =>
        Promise.resolve(
          args.where.estado === 'COMPLETADA'
            ? { _count: 3, _sum: { total: 62000, subtotal: 65000, descuento: 3000 } }
            : { _count: 1, _sum: { total: 50000 } },
        ),
      ),
    },
    // Reparto por método: 2 ventas tocan efectivo y 1 tarjeta.
    ventaPago: {
      groupBy: jest.fn().mockResolvedValue([
        { metodo: 'TARJETA', _count: { _all: 1 }, _sum: { monto: 27000 } },
        { metodo: 'EFECTIVO', _count: { _all: 2 }, _sum: { monto: 35000 } },
      ]),
    },
    gasto: { aggregate: jest.fn().mockResolvedValue({ _count: 2, _sum: { monto: 10000 } }) },
    $queryRaw: jest.fn().mockResolvedValue([{ costo: 18000n, sinCosto: 2n }]),
  };
  return { prisma, service: new ReportesService(prisma as unknown as PrismaService) };
}

describe('ReportesService.resumen', () => {
  it('suma ventas completadas, gastos, balance y ganancia estimada', async () => {
    const { prisma, service } = crear();
    const r = await service.resumen(DUENO, { desde: '2026-12-05', hasta: '2026-12-05' });

    expect(r).toMatchObject({
      ventas: { cantidad: 3, total: 62000 },
      gastos: { cantidad: 2, total: 10000 },
      balance: 52000,
      anuladas: { cantidad: 1, total: 50000 },
      ganancia: {
        ventasSinItbis: 62000,
        costoVendido: 18000,
        ganancia: 34000,
        unidadesSinCosto: 2,
      },
    });
    // Efectivo primero, aunque la BD lo devuelva en otro orden.
    expect(r.ventasPorMetodo.map((v) => v.metodo)).toEqual(['EFECTIVO', 'TARJETA']);
    // Un día de RD: de 04:00 UTC a 04:00 UTC del día siguiente, solo del negocio.
    expect(prisma.venta.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          negocioId: 'neg-1',
          estado: 'COMPLETADA',
          creadaEn: {
            gte: new Date('2026-12-05T04:00:00Z'),
            lt: new Date('2026-12-06T04:00:00Z'),
          },
        },
      }),
    );
    expect(prisma.ventaPago.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          negocioId: 'neg-1',
          venta: {
            estado: 'COMPLETADA',
            creadaEn: {
              gte: new Date('2026-12-05T04:00:00Z'),
              lt: new Date('2026-12-06T04:00:00Z'),
            },
          },
        },
      }),
    );
  });

  it('el cajero no recibe la ganancia ni se calcula', async () => {
    const { prisma, service } = crear();
    const r = await service.resumen(CAJERO, { desde: '2026-12-05', hasta: '2026-12-05' });
    expect(r.ganancia).toBeNull();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});
