import { AppException } from '../../common/errors/app.exception';
import type { PrismaService } from '../../prisma/prisma.service';
import { VentasService } from './ventas.service';

const CAJERO = { usuarioId: 'usr-2', negocioId: 'neg-1', rol: 'CAJERO' as const };

function crear({ permitirSinStock = true, incluyeItbis = true, cajaAbierta = true } = {}) {
  const tx = {
    // Primero la fila del negocio; después la caja abierta (cajaAbiertaId).
    $queryRaw: jest.fn((sql: TemplateStringsArray) =>
      Promise.resolve(
        sql.join('').includes('SesionCaja')
          ? cajaAbierta
            ? [{ id: 'caja-1' }]
            : []
          : [{ preciosIncluyenItbis: incluyeItbis, permitirVentaSinStock: permitirSinStock }],
      ),
    ),
    producto: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { id: 'p1', nombre: 'Refresco', precio: 5900, itbis: 18, existencias: 10 },
        ]),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    venta: {
      aggregate: jest.fn().mockResolvedValue({ _max: { numero: 41 } }),
      create: jest.fn((args: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...args.data, creadaEn: new Date(), items: [] }),
      ),
    },
    cliente: { findFirst: jest.fn().mockResolvedValue({ nombre: 'Rosa', activo: true }) },
  };
  const prisma = {
    $transaction: jest.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  return { service: new VentasService(prisma as unknown as PrismaService), tx };
}

async function codigoDe(promesa: Promise<unknown>): Promise<string | undefined> {
  try {
    await promesa;
    return undefined;
  } catch (error) {
    return error instanceof AppException ? error.code : 'OTRO';
  }
}

describe('VentasService.crear', () => {
  it('usa precio e ITBIS de la BD, numera la siguiente y la liga a la caja abierta', async () => {
    const { service, tx } = crear();
    await service.crear(CAJERO, {
      items: [{ productoId: 'p1', cantidad: 2 }],
      metodoPago: 'EFECTIVO',
      recibido: 20000,
    });

    const [[{ data }]] = tx.venta.create.mock.calls as [[{ data: Record<string, unknown> }]];
    expect(data).toMatchObject({
      negocioId: 'neg-1',
      usuarioId: 'usr-2',
      numero: 42,
      sesionCajaId: 'caja-1',
      subtotal: 10000,
      itbis: 1800,
      total: 11800,
      recibido: 20000,
      devuelta: 8200,
    });
    expect(tx.producto.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['p1'] }, negocioId: 'neg-1', activo: true },
      }),
    );
  });

  it('no vende con la caja cerrada', async () => {
    const { service, tx } = crear({ cajaAbierta: false });
    expect(
      await codigoDe(
        service.crear(CAJERO, {
          items: [{ productoId: 'p1', cantidad: 1 }],
          metodoPago: 'TARJETA',
        }),
      ),
    ).toBe('CAJA_CERRADA');
    expect(tx.producto.updateMany).not.toHaveBeenCalled();
    expect(tx.venta.create).not.toHaveBeenCalled();
  });

  it('sin permiso de vender sin existencias, descuenta solo si alcanza', async () => {
    const { service, tx } = crear({ permitirSinStock: false });
    tx.producto.updateMany.mockResolvedValue({ count: 0 });

    expect(
      await codigoDe(
        service.crear(CAJERO, {
          items: [{ productoId: 'p1', cantidad: 50 }],
          metodoPago: 'TARJETA',
        }),
      ),
    ).toBe('SIN_EXISTENCIAS');
    expect(tx.producto.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', negocioId: 'neg-1', existencias: { gte: 50 } },
      data: { existencias: { decrement: 50 } },
    });
    expect(tx.venta.create).not.toHaveBeenCalled();
  });

  it('el efectivo exacto se asume si no dicen cuánto les dieron', async () => {
    const { service, tx } = crear();
    await service.crear(CAJERO, {
      items: [{ productoId: 'p1', cantidad: 1 }],
      metodoPago: 'EFECTIVO',
    });
    const [[{ data }]] = tx.venta.create.mock.calls as [[{ data: Record<string, unknown> }]];
    expect(data).toMatchObject({ recibido: 5900, devuelta: 0 });
  });

  it('fiado con un cliente que no es del negocio responde 404', async () => {
    const { service, tx } = crear();
    tx.cliente.findFirst.mockResolvedValue(null);
    expect(
      await codigoDe(
        service.crear(CAJERO, {
          items: [{ productoId: 'p1', cantidad: 1 }],
          metodoPago: 'FIADO',
          clienteId: 'cli-ajeno',
        }),
      ),
    ).toBe('CLIENTE_NO_ENCONTRADO');
  });
});
