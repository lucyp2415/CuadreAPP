import { createHash } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AppException } from '../../common/errors/app.exception';
import type { Env } from '../../config/env';
import type { PrismaService } from '../../prisma/prisma.service';
import { RefreshTokenService } from './refresh-token.service';

const SECRETO = 'secreto-de-refresh-para-pruebas-unitarias-123';

function crear() {
  const prisma = {
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };
  const config = { get: () => SECRETO } as unknown as ConfigService<Env, true>;
  const service = new RefreshTokenService(
    prisma as unknown as PrismaService,
    new JwtService(),
    config,
  );
  return { service, prisma };
}

const sha256 = (texto: string) => createHash('sha256').update(texto).digest('hex');

/** Emite un token y devuelve la fila que se habría guardado. */
async function emitir(service: RefreshTokenService, prisma: ReturnType<typeof crear>['prisma']) {
  const { token, expiraEn } = await service.emitir('usr-1');
  const [[{ data }]] = prisma.refreshToken.create.mock.calls as [
    [{ data: { id: string; usuarioId: string; hash: string; expiraEn: Date } }],
  ];
  return { token, expiraEn, fila: { ...data, revocado: false } };
}

async function codigoDe(promesa: Promise<unknown>): Promise<string | undefined> {
  try {
    await promesa;
    return undefined;
  } catch (error) {
    return error instanceof AppException ? error.code : 'OTRO';
  }
}

describe('RefreshTokenService', () => {
  it('guarda solo el hash del token y una expiración de 30 días', async () => {
    const { service, prisma } = crear();
    const { token, fila } = await emitir(service, prisma);

    expect(fila.hash).toBe(sha256(token));
    expect(fila.hash).not.toBe(token);
    const dias = (fila.expiraEn.getTime() - Date.now()) / 86_400_000;
    expect(dias).toBeGreaterThan(29.9);
    expect(dias).toBeLessThanOrEqual(30);
  });

  it('consume un token válido revocándolo de forma atómica', async () => {
    const { service, prisma } = crear();
    const { token, fila } = await emitir(service, prisma);
    prisma.refreshToken.findUnique.mockResolvedValue(fila);
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });

    await expect(service.consumir(token)).resolves.toBe('usr-1');
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { id: fila.id, revocado: false },
      data: { revocado: true },
    });
  });

  it('si el token ya se usó, revoca todas las sesiones del usuario', async () => {
    const { service, prisma } = crear();
    const { token, fila } = await emitir(service, prisma);
    prisma.refreshToken.findUnique.mockResolvedValue({ ...fila, revocado: true });
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 0 });

    expect(await codigoDe(service.consumir(token))).toBe('SESION_VENCIDA');
    expect(prisma.refreshToken.updateMany).toHaveBeenLastCalledWith({
      where: { usuarioId: 'usr-1', revocado: false },
      data: { revocado: true },
    });
  });

  it('rechaza tokens ausentes, mal firmados o que no coinciden con la BD', async () => {
    const { service, prisma } = crear();
    const { token, fila } = await emitir(service, prisma);

    expect(await codigoDe(service.consumir(undefined))).toBe('SESION_VENCIDA');

    const otroSecreto = await new JwtService().signAsync(
      { sub: 'usr-1' },
      { secret: 'otro-secreto-cualquiera-0123456789', jwtid: fila.id },
    );
    expect(await codigoDe(service.consumir(otroSecreto))).toBe('SESION_VENCIDA');

    prisma.refreshToken.findUnique.mockResolvedValue({ ...fila, hash: 'otro-hash' });
    expect(await codigoDe(service.consumir(token))).toBe('SESION_VENCIDA');

    prisma.refreshToken.findUnique.mockResolvedValue({
      ...fila,
      expiraEn: new Date(Date.now() - 1),
    });
    expect(await codigoDe(service.consumir(token))).toBe('SESION_VENCIDA');

    expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
  });

  it('logout no falla con un token inválido', async () => {
    const { service, prisma } = crear();
    await expect(service.revocar('basura')).resolves.toBeUndefined();
    await expect(service.revocar(undefined)).resolves.toBeUndefined();
    expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
  });
});
