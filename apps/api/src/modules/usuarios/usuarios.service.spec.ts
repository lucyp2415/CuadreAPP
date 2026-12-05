import { AppException } from '../../common/errors/app.exception';
import type { PrismaService } from '../../prisma/prisma.service';
import { verificarPassword } from '../auth/password';
import { UsuariosService } from './usuarios.service';

const DUENO = { usuarioId: 'usr-dueno', negocioId: 'neg-1', rol: 'DUENO' as const };
const CAJERO = {
  id: 'usr-cajero',
  nombre: 'Juan',
  email: 'juan@x.do',
  rol: 'CAJERO',
  activo: true,
};

function crear() {
  const prisma = {
    usuario: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(),
      update: jest.fn(),
    },
    refreshToken: { updateMany: jest.fn() },
    $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  return { service: new UsuariosService(prisma as unknown as PrismaService), prisma };
}

async function codigoDe(promesa: Promise<unknown>): Promise<string | undefined> {
  try {
    await promesa;
    return undefined;
  } catch (error) {
    return error instanceof AppException ? error.code : 'OTRO';
  }
}

describe('UsuariosService', () => {
  it('lista solo los usuarios del negocio de la sesión', async () => {
    const { service, prisma } = crear();
    prisma.usuario.findMany.mockResolvedValue([]);
    await service.listar('neg-1');
    expect(prisma.usuario.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { negocioId: 'neg-1' } }),
    );
  });

  it('crea el usuario en el negocio de la sesión con la contraseña cifrada', async () => {
    const { service, prisma } = crear();
    prisma.usuario.create.mockResolvedValue(CAJERO);

    await service.crear('neg-1', {
      nombre: 'Juan',
      email: 'juan@x.do',
      password: 'clave-segura',
      rol: 'CAJERO',
    });

    const [[{ data }]] = prisma.usuario.create.mock.calls as [
      [{ data: { negocioId: string; passwordHash: string; password?: string } }],
    ];
    expect(data.negocioId).toBe('neg-1');
    expect(data.password).toBeUndefined();
    expect(await verificarPassword('clave-segura', data.passwordHash)).toBe(true);
  });

  it('rechaza un correo que ya existe', async () => {
    const { service, prisma } = crear();
    prisma.usuario.count.mockResolvedValue(1);
    expect(
      await codigoDe(
        service.crear('neg-1', {
          nombre: 'J',
          email: 'a@b.do',
          password: '12345678',
          rol: 'CAJERO',
        }),
      ),
    ).toBe('EMAIL_EN_USO');
  });

  it('responde 404 si el usuario no es del negocio', async () => {
    const { service, prisma } = crear();
    prisma.usuario.findFirst.mockResolvedValue(null);
    expect(await codigoDe(service.actualizar(DUENO, 'usr-ajeno', { activo: false }))).toBe(
      'USUARIO_NO_ENCONTRADO',
    );
    expect(prisma.usuario.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'usr-ajeno', negocioId: 'neg-1' } }),
    );
  });

  it('nadie se desactiva ni se quita el rol de dueño a sí mismo', async () => {
    const { service, prisma } = crear();
    prisma.usuario.findFirst.mockResolvedValue({ ...CAJERO, id: DUENO.usuarioId, rol: 'DUENO' });
    expect(await codigoDe(service.actualizar(DUENO, DUENO.usuarioId, { activo: false }))).toBe(
      'NO_PUEDES_CAMBIARTE',
    );
    expect(await codigoDe(service.actualizar(DUENO, DUENO.usuarioId, { rol: 'CAJERO' }))).toBe(
      'NO_PUEDES_CAMBIARTE',
    );
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });

  it('desactivar cierra las sesiones; cambiar el nombre no', async () => {
    const { service, prisma } = crear();
    prisma.usuario.findFirst.mockResolvedValue(CAJERO);
    prisma.usuario.update.mockResolvedValue(CAJERO);

    await service.actualizar(DUENO, CAJERO.id, { nombre: 'Juan Pablo' });
    expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();

    await service.actualizar(DUENO, CAJERO.id, { activo: false });
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { usuarioId: CAJERO.id, revocado: false },
      data: { revocado: true },
    });
  });

  it('una contraseña nueva se guarda cifrada y cierra las sesiones', async () => {
    const { service, prisma } = crear();
    prisma.usuario.findFirst.mockResolvedValue(CAJERO);
    prisma.usuario.update.mockResolvedValue(CAJERO);

    await service.actualizar(DUENO, CAJERO.id, { password: 'nueva-clave-1' });

    const [[{ data, where }]] = prisma.usuario.update.mock.calls as [
      [{ data: { passwordHash: string }; where: unknown }],
    ];
    expect(where).toEqual({ id: CAJERO.id, negocioId: 'neg-1' });
    expect(await verificarPassword('nueva-clave-1', data.passwordHash)).toBe(true);
    expect(prisma.refreshToken.updateMany).toHaveBeenCalled();
  });
});
