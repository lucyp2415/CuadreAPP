import { AppException } from '../../common/errors/app.exception';
import type { PrismaService } from '../../prisma/prisma.service';
import { NegociosService } from './negocios.service';

function crear() {
  const prisma = {
    negocio: { findUnique: jest.fn(), count: jest.fn(), update: jest.fn() },
  };
  return { service: new NegociosService(prisma as unknown as PrismaService), prisma };
}

describe('NegociosService', () => {
  it('lee el negocio por el id de la sesión y nunca devuelve campos internos', async () => {
    const { service, prisma } = crear();
    prisma.negocio.findUnique.mockResolvedValue({ id: 'neg-1', nombre: 'Colmado' });

    await service.obtener('neg-1');

    const [[argumentos]] = prisma.negocio.findUnique.mock.calls as [
      [{ where: unknown; select: object }],
    ];
    expect(argumentos.where).toEqual({ id: 'neg-1' });
    expect(Object.keys(argumentos.select)).not.toContain('creadoEn');
  });

  it('responde 404 si el negocio no existe', async () => {
    const { service, prisma } = crear();
    prisma.negocio.findUnique.mockResolvedValue(null);

    await expect(service.obtener('neg-x')).rejects.toBeInstanceOf(AppException);
  });

  it('actualiza solo el negocio de la sesión con los campos enviados', async () => {
    const { service, prisma } = crear();
    prisma.negocio.count.mockResolvedValue(1);
    prisma.negocio.update.mockResolvedValue({ id: 'neg-1' });

    await service.actualizar('neg-1', { telefono: null, preciosIncluyenItbis: false });

    expect(prisma.negocio.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'neg-1' },
        data: { telefono: null, preciosIncluyenItbis: false },
      }),
    );
  });
});
