import { AppException } from '../../common/errors/app.exception';
import type { PrismaService } from '../../prisma/prisma.service';
import type { CategoriasService } from '../categorias/categorias.service';
import type { FotosService } from '../fotos/fotos.service';
import { ProductosService } from './productos.service';

const DUENO = { usuarioId: 'usr-1', negocioId: 'neg-1', rol: 'DUENO' as const };
const CAJERO = { usuarioId: 'usr-2', negocioId: 'neg-1', rol: 'CAJERO' as const };
const FILA = {
  id: 'prod-1',
  nombre: 'Refresco',
  codigo: null,
  precio: 6000,
  costo: 4000,
  itbis: 18,
  existencias: 10,
  imagenUrl: null,
  activo: true,
  categoria: null,
};

function crear() {
  const producto = {
    count: jest.fn(),
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findFirstOrThrow: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  };
  const auditoria = { create: jest.fn() };
  const prisma = {
    producto,
    auditoria,
    $transaction: jest.fn((arg: unknown) =>
      typeof arg === 'function'
        ? (arg as (tx: unknown) => Promise<unknown>)({ producto, auditoria })
        : Promise.all(arg as Promise<unknown>[]),
    ),
  };
  const categorias = { exigirExiste: jest.fn() };
  const fotos = { guardar: jest.fn(), borrar: jest.fn() };
  const service = new ProductosService(
    prisma as unknown as PrismaService,
    categorias as unknown as CategoriasService,
    fotos as unknown as FotosService,
  );
  return { service, prisma, categorias };
}

async function codigoDe(promesa: Promise<unknown>): Promise<string | undefined> {
  try {
    await promesa;
    return undefined;
  } catch (error) {
    return error instanceof AppException ? error.code : 'OTRO';
  }
}

describe('ProductosService', () => {
  it('filtra siempre por el negocio de la sesión y solo activos', async () => {
    const { service, prisma } = crear();
    prisma.producto.count.mockResolvedValue(0);
    prisma.producto.findMany.mockResolvedValue([]);

    await service.listar(DUENO, { page: 2, buscar: 'ref', agotados: true });

    const [[{ where, skip, take }]] = prisma.producto.findMany.mock.calls as [
      [{ where: Record<string, unknown>; skip: number; take: number }],
    ];
    expect(where).toMatchObject({
      negocioId: 'neg-1',
      activo: true,
      existencias: { lte: 0 },
    });
    expect(where.OR).toHaveLength(2);
    expect({ skip, take }).toEqual({ skip: 30, take: 30 });
  });

  it('al cajero no le muestra el costo', async () => {
    const { service, prisma } = crear();
    prisma.producto.findFirst.mockResolvedValue(FILA);

    expect((await service.obtener(DUENO, 'prod-1')).costo).toBe(4000);
    expect((await service.obtener(CAJERO, 'prod-1')).costo).toBeNull();
  });

  it('verifica que la categoría sea del negocio antes de crear', async () => {
    const { service, prisma, categorias } = crear();
    prisma.producto.create.mockResolvedValue(FILA);

    await service.crear(DUENO, {
      nombre: 'Refresco',
      precio: 6000,
      itbis: 18,
      existencias: 0,
      categoriaId: 'cat-1',
    });

    expect(categorias.exigirExiste).toHaveBeenCalledWith('neg-1', 'cat-1');
    expect(prisma.producto.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ negocioId: 'neg-1' }) as unknown }),
    );
  });

  it('al reactivar revisa que su código siga libre', async () => {
    const { service, prisma } = crear();
    prisma.producto.findFirst
      .mockResolvedValueOnce({ codigo: 'ABC' })
      .mockResolvedValueOnce({ nombre: 'Otro' });

    expect(await codigoDe(service.actualizar(DUENO, 'prod-1', { activo: true }))).toBe(
      'CODIGO_EN_USO',
    );
    expect(prisma.producto.update).not.toHaveBeenCalled();
  });

  describe('ajustarStock', () => {
    it('la salida resta solo si alcanza, en el mismo UPDATE', async () => {
      const { service, prisma } = crear();
      prisma.producto.findFirst.mockResolvedValue({ existencias: 3, nombre: 'Leche' });
      prisma.producto.updateMany.mockResolvedValue({ count: 0 });

      expect(
        await codigoDe(service.ajustarStock(DUENO, 'prod-1', { tipo: 'SALIDA', cantidad: 5 })),
      ).toBe('EXISTENCIAS_INSUFICIENTES');
      expect(prisma.producto.updateMany).toHaveBeenCalledWith({
        where: { id: 'prod-1', negocioId: 'neg-1', existencias: { gte: 5 } },
        data: { existencias: { decrement: 5 } },
      });
      expect(prisma.auditoria.create).not.toHaveBeenCalled();
    });

    it('la entrada suma de forma atómica y se audita', async () => {
      const { service, prisma } = crear();
      prisma.producto.findFirst.mockResolvedValue({ existencias: 10, nombre: 'Refresco' });
      prisma.producto.update.mockResolvedValue({ ...FILA, existencias: 22 });

      const res = await service.ajustarStock(DUENO, 'prod-1', {
        tipo: 'ENTRADA',
        cantidad: 12,
        motivo: 'Llegó el camión',
      });

      expect(res).toMatchObject({ antes: 10, despues: 22 });
      expect(prisma.producto.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { existencias: { increment: 12 } } }),
      );
      expect(prisma.auditoria.create).toHaveBeenCalledWith({
        data: {
          negocioId: 'neg-1',
          usuarioId: 'usr-1',
          accion: 'AJUSTE_STOCK',
          entidad: 'Producto',
          entidadId: 'prod-1',
          datos: {
            tipo: 'ENTRADA',
            cantidad: 12,
            motivo: 'Llegó el camión',
            antes: 10,
            despues: 22,
          },
        },
      });
    });

    it('responde 404 con un producto de otro negocio', async () => {
      const { service, prisma } = crear();
      prisma.producto.findFirst.mockResolvedValue(null);
      expect(
        await codigoDe(service.ajustarStock(DUENO, 'ajeno', { tipo: 'CONTEO', cantidad: 0 })),
      ).toBe('PRODUCTO_NO_ENCONTRADO');
    });
  });
});
