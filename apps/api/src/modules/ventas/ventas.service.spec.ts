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
          : [
              {
                preciosIncluyenItbis: incluyeItbis,
                permitirVentaSinStock: permitirSinStock,
                usaFiado: true,
              },
            ],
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
        Promise.resolve({
          ...args.data,
          pagos: (args.data.pagos as { create: unknown[] }).create,
          creadaEn: new Date(),
          items: [],
        }),
      ),
    },
    cliente: { findFirst: jest.fn().mockResolvedValue({ nombre: 'Rosa', activo: true }) },
    // Sin vendedores activos por defecto: elegir quién atendió no hace falta.
    vendedor: {
      count: jest.fn().mockResolvedValue(0),
      findFirst: jest.fn().mockResolvedValue({ id: 'ven-1', nombre: 'María', activo: true }),
    },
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

  it('cobra el precio cambiado en la línea y guarda el normal en precioLista', async () => {
    const { service, tx } = crear();
    await service.crear(CAJERO, {
      items: [{ productoId: 'p1', cantidad: 2, precioUnit: 4720 }],
      metodoPago: 'TARJETA',
    });

    const [[{ data }]] = tx.venta.create.mock.calls as [
      [{ data: { total: number; items: { create: Record<string, unknown>[] } } }],
    ];
    // 2 × 47.20 con ITBIS incluido = 94.40.
    expect(data.total).toBe(9440);
    expect(data.items.create[0]).toMatchObject({ precioUnit: 4720, precioLista: 5900 });
  });

  it('si el precio enviado es el mismo del catálogo no lo marca como cambiado', async () => {
    const { service, tx } = crear();
    await service.crear(CAJERO, {
      items: [{ productoId: 'p1', cantidad: 1, precioUnit: 5900 }],
      metodoPago: 'TARJETA',
    });
    const [[{ data }]] = tx.venta.create.mock.calls as [
      [{ data: { items: { create: Record<string, unknown>[] } } }],
    ];
    expect(data.items.create[0]).toMatchObject({ precioUnit: 5900, precioLista: null });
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

  describe('pago combinado', () => {
    // 2 refrescos de 59.00 con ITBIS incluido = 118.00.
    const items = [{ productoId: 'p1', cantidad: 2 }];

    it('guarda una parte por método y saca la devuelta solo del efectivo', async () => {
      const { service, tx } = crear();
      const venta = await service.crear(CAJERO, {
        items,
        metodoPago: 'MIXTO',
        pagos: [
          { metodo: 'EFECTIVO', monto: 5000 },
          { metodo: 'TRANSFERENCIA', monto: 6800 },
        ],
        recibido: 10000,
      });
      const [[{ data }]] = tx.venta.create.mock.calls as [[{ data: Record<string, unknown> }]];
      expect(data).toMatchObject({
        metodoPago: 'MIXTO',
        total: 11800,
        recibido: 10000,
        devuelta: 5000,
        pagos: {
          create: [
            { metodo: 'EFECTIVO', monto: 5000, negocioId: 'neg-1' },
            { metodo: 'TRANSFERENCIA', monto: 6800, negocioId: 'neg-1' },
          ],
        },
      });
      expect(venta.pagos).toHaveLength(2);
    });

    it('sin efectivo no hay recibido ni devuelta', async () => {
      const { service, tx } = crear();
      await service.crear(CAJERO, {
        items,
        metodoPago: 'MIXTO',
        pagos: [
          { metodo: 'TARJETA', monto: 8000 },
          { metodo: 'TRANSFERENCIA', monto: 3800 },
        ],
      });
      const [[{ data }]] = tx.venta.create.mock.calls as [[{ data: Record<string, unknown> }]];
      expect(data).toMatchObject({ recibido: null, devuelta: null });
    });

    it('rechaza partes que no suman el total (que calcula el backend)', async () => {
      const { service, tx } = crear();
      const codigo = await codigoDe(
        service.crear(CAJERO, {
          items,
          metodoPago: 'MIXTO',
          pagos: [
            { metodo: 'EFECTIVO', monto: 5000 },
            { metodo: 'TARJETA', monto: 5000 },
          ],
        }),
      );
      expect(codigo).toBe('PAGOS_NO_CUADRAN');
      expect(tx.venta.create).not.toHaveBeenCalled();
    });

    it('rechaza recibir menos efectivo que su parte', async () => {
      const { service } = crear();
      const codigo = await codigoDe(
        service.crear(CAJERO, {
          items,
          metodoPago: 'MIXTO',
          pagos: [
            { metodo: 'EFECTIVO', monto: 5000 },
            { metodo: 'TARJETA', monto: 6800 },
          ],
          recibido: 4000,
        }),
      );
      expect(codigo).toBe('EFECTIVO_INSUFICIENTE');
    });

    it('un solo método guarda una parte con el total', async () => {
      const { service, tx } = crear();
      await service.crear(CAJERO, { items, metodoPago: 'TARJETA' });
      const [[{ data }]] = tx.venta.create.mock.calls as [[{ data: Record<string, unknown> }]];
      expect(data).toMatchObject({
        pagos: { create: [{ metodo: 'TARJETA', monto: 11800, negocioId: 'neg-1' }] },
      });
    });
  });

  describe('vendedor', () => {
    it('guarda quién atendió (la comisión sale de los rangos en el reporte)', async () => {
      const { service, tx } = crear();
      await service.crear(CAJERO, {
        items: [{ productoId: 'p1', cantidad: 2 }],
        metodoPago: 'TARJETA',
        vendedorId: 'ven-1',
      });
      const [[{ data }]] = tx.venta.create.mock.calls as [[{ data: Record<string, unknown> }]];
      expect(data).toMatchObject({ total: 11800, vendedorId: 'ven-1' });
      expect(data).not.toHaveProperty('comision');
      expect(tx.vendedor.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'ven-1', negocioId: 'neg-1' } }),
      );
    });

    it('sin vendedores en el negocio la venta va sin vendedor ni comisión', async () => {
      const { service, tx } = crear();
      await service.crear(CAJERO, {
        items: [{ productoId: 'p1', cantidad: 1 }],
        metodoPago: 'TARJETA',
      });
      const [[{ data }]] = tx.venta.create.mock.calls as [[{ data: Record<string, unknown> }]];
      expect(data).toMatchObject({ vendedorId: null });
    });

    it('con vendedores activos exige elegir quién atendió', async () => {
      const { service, tx } = crear();
      tx.vendedor.count.mockResolvedValue(2);
      const codigo = await codigoDe(
        service.crear(CAJERO, {
          items: [{ productoId: 'p1', cantidad: 1 }],
          metodoPago: 'TARJETA',
        }),
      );
      expect(codigo).toBe('VENDEDOR_REQUERIDO');
      expect(tx.venta.create).not.toHaveBeenCalled();
    });

    it('rechaza un vendedor de otro negocio o desactivado', async () => {
      const { service, tx } = crear();
      tx.vendedor.findFirst.mockResolvedValueOnce(null);
      const venta = { items: [{ productoId: 'p1', cantidad: 1 }], metodoPago: 'TARJETA' as const };
      expect(await codigoDe(service.crear(CAJERO, { ...venta, vendedorId: 'ajeno' }))).toBe(
        'VENDEDOR_NO_ENCONTRADO',
      );
      tx.vendedor.findFirst.mockResolvedValueOnce({
        id: 'ven-2',
        nombre: 'Ana',
        activo: false,
      });
      expect(await codigoDe(service.crear(CAJERO, { ...venta, vendedorId: 'ven-2' }))).toBe(
        'VENDEDOR_INACTIVO',
      );
      expect(tx.venta.create).not.toHaveBeenCalled();
    });
  });
});
