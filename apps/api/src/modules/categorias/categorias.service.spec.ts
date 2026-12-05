import { AppException } from '../../common/errors/app.exception';
import type { PrismaService } from '../../prisma/prisma.service';
import { CategoriasService } from './categorias.service';

function crear() {
  const prisma = {
    categoria: {
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
  };
  return { service: new CategoriasService(prisma as unknown as PrismaService), prisma };
}

describe('CategoriasService', () => {
  it('devuelve cuántos productos activos tiene cada categoría', async () => {
    const { service, prisma } = crear();
    prisma.categoria.findMany.mockResolvedValue([
      { id: 'c1', nombre: 'Bebidas', _count: { productos: 4 } },
    ]);
    expect(await service.listar('neg-1')).toEqual([{ id: 'c1', nombre: 'Bebidas', productos: 4 }]);
  });

  it('no deja repetir un nombre en el mismo negocio', async () => {
    const { service, prisma } = crear();
    prisma.categoria.count.mockResolvedValue(1);
    await expect(service.crear('neg-1', { nombre: 'bebidas' })).rejects.toMatchObject({
      code: 'CATEGORIA_EXISTE',
    });
    expect(prisma.categoria.count).toHaveBeenCalledWith({
      where: { negocioId: 'neg-1', nombre: { equals: 'bebidas', mode: 'insensitive' } },
    });
  });

  it('borrar una categoría ajena responde 404', async () => {
    const { service, prisma } = crear();
    prisma.categoria.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.eliminar('neg-1', 'c-ajena')).rejects.toBeInstanceOf(AppException);
    expect(prisma.categoria.deleteMany).toHaveBeenCalledWith({
      where: { id: 'c-ajena', negocioId: 'neg-1' },
    });
  });
});
