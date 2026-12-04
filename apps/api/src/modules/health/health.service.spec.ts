import { AppException } from '../../common/errors/app.exception';
import type { PrismaService } from '../../prisma/prisma.service';
import { HealthService } from './health.service';

function crearServicio(queryRaw: jest.Mock): HealthService {
  return new HealthService({ $queryRaw: queryRaw } as unknown as PrismaService);
}

describe('HealthService', () => {
  it('responde ok cuando la base de datos contesta', async () => {
    const service = crearServicio(jest.fn().mockResolvedValue([{ '?column?': 1 }]));

    await expect(service.check()).resolves.toMatchObject({ estado: 'ok', baseDeDatos: 'ok' });
  });

  it('lanza 503 con mensaje en español cuando la base de datos falla', async () => {
    const service = crearServicio(jest.fn().mockRejectedValue(new Error('ECONNREFUSED')));

    const error = await service.check().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AppException);
    expect(error).toMatchObject({ code: 'BASE_DE_DATOS_NO_DISPONIBLE' });
    expect((error as AppException).getStatus()).toBe(503);
  });
});
