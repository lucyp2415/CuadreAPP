import type { JwtService } from '@nestjs/jwt';
import { AppException } from '../../common/errors/app.exception';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from './auth.service';
import { LimiteIntentosService } from './limite-intentos.service';
import { hashPassword } from './password';
import type { RefreshTokenService } from './refresh-token.service';

const NEGOCIO = {
  id: 'neg-1',
  nombre: 'Colmado Don Pedro',
  rnc: null,
  telefono: null,
  direccion: null,
  preciosIncluyenItbis: true,
  permitirVentaSinStock: true,
  diasCambio: 5,
  usaFiado: true,
};
const USUARIO = {
  id: 'usr-1',
  nombre: 'Pedro',
  email: 'pedro@colmado.do',
  rol: 'DUENO' as const,
  activo: true,
  negocioId: 'neg-1',
  negocio: NEGOCIO,
};

function crear() {
  const prisma = {
    usuario: { findUnique: jest.fn(), findFirst: jest.fn() },
    negocio: { create: jest.fn() },
  };
  const jwt = { signAsync: jest.fn().mockResolvedValue('access-token') };
  const refresh = {
    emitir: jest.fn().mockResolvedValue({ token: 'refresh-token', expiraEn: new Date() }),
    consumir: jest.fn(),
    revocar: jest.fn(),
    revocarTodos: jest.fn(),
    limpiarVencidos: jest.fn(),
  };
  const limites = new LimiteIntentosService();
  const service = new AuthService(
    prisma as unknown as PrismaService,
    jwt as unknown as JwtService,
    refresh as unknown as RefreshTokenService,
    limites,
  );
  return { service, prisma, jwt, refresh, limites };
}

async function codigoDe(promesa: Promise<unknown>): Promise<string | undefined> {
  try {
    await promesa;
    return undefined;
  } catch (error) {
    return error instanceof AppException ? error.code : 'OTRO';
  }
}

const REGISTRO = {
  nombreNegocio: 'Colmado Don Pedro',
  nombre: 'Pedro',
  email: 'pedro@colmado.do',
  password: 'clave-segura',
};

describe('AuthService', () => {
  describe('registro', () => {
    it('crea el negocio con un usuario DUENO y con la contraseña hasheada', async () => {
      const { service, prisma, jwt } = crear();
      prisma.usuario.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(USUARIO);
      prisma.negocio.create.mockResolvedValue({ usuarios: [{ id: 'usr-1' }] });

      const { sesion, refresh } = await service.registro(REGISTRO);

      const [[argumentos]] = prisma.negocio.create.mock.calls as [[{ data: unknown }]];
      expect(argumentos.data).toMatchObject({
        nombre: 'Colmado Don Pedro',
        usuarios: { create: { nombre: 'Pedro', email: 'pedro@colmado.do', rol: 'DUENO' } },
      });
      const creado = (argumentos.data as { usuarios: { create: { passwordHash: string } } })
        .usuarios.create;
      expect(creado.passwordHash).toMatch(/^scrypt\$/);

      expect(jwt.signAsync).toHaveBeenCalledWith({
        sub: 'usr-1',
        negocioId: 'neg-1',
        rol: 'DUENO',
      });
      expect(sesion).toEqual({
        accessToken: 'access-token',
        usuario: { id: 'usr-1', nombre: 'Pedro', email: 'pedro@colmado.do', rol: 'DUENO' },
        negocio: NEGOCIO,
      });
      expect(refresh.token).toBe('refresh-token');
    });

    it('rechaza un correo ya registrado', async () => {
      const { service, prisma } = crear();
      prisma.usuario.findUnique.mockResolvedValue({ id: 'otro' });

      expect(await codigoDe(service.registro(REGISTRO))).toBe('EMAIL_EN_USO');
      expect(prisma.negocio.create).not.toHaveBeenCalled();
    });

    it('traduce la carrera de dos registros simultáneos (P2002) a EMAIL_EN_USO', async () => {
      const { service, prisma } = crear();
      prisma.usuario.findUnique.mockResolvedValue(null);
      prisma.negocio.create.mockRejectedValue(Object.assign(new Error('único'), { code: 'P2002' }));

      expect(await codigoDe(service.registro(REGISTRO))).toBe('EMAIL_EN_USO');
    });
  });

  describe('login', () => {
    it('abre sesión con la contraseña correcta y limpia tokens vencidos', async () => {
      const { service, prisma, refresh } = crear();
      const passwordHash = await hashPassword('clave-segura');
      prisma.usuario.findUnique
        .mockResolvedValueOnce({ id: 'usr-1', passwordHash, activo: true })
        .mockResolvedValueOnce(USUARIO);

      const { sesion } = await service.login({
        email: 'pedro@colmado.do',
        password: 'clave-segura',
      });

      expect(sesion.usuario.id).toBe('usr-1');
      expect(refresh.limpiarVencidos).toHaveBeenCalledWith('usr-1');
    });

    it('da el mismo error con contraseña mala o correo inexistente', async () => {
      const { service, prisma } = crear();
      const passwordHash = await hashPassword('clave-segura');
      prisma.usuario.findUnique.mockResolvedValueOnce({ id: 'usr-1', passwordHash, activo: true });
      const mala = await codigoDe(service.login({ email: 'pedro@colmado.do', password: 'otra' }));

      prisma.usuario.findUnique.mockResolvedValueOnce(null);
      const inexistente = await codigoDe(service.login({ email: 'nadie@x.do', password: 'otra' }));

      expect(mala).toBe('CREDENCIALES_INVALIDAS');
      expect(inexistente).toBe('CREDENCIALES_INVALIDAS');
    });

    it('no deja entrar a un usuario desactivado', async () => {
      const { service, prisma, refresh } = crear();
      const passwordHash = await hashPassword('clave-segura');
      prisma.usuario.findUnique.mockResolvedValueOnce({ id: 'usr-1', passwordHash, activo: false });

      expect(
        await codigoDe(service.login({ email: 'pedro@colmado.do', password: 'clave-segura' })),
      ).toBe('USUARIO_INACTIVO');
      expect(refresh.emitir).not.toHaveBeenCalled();
    });

    it('tras 5 fallos con el mismo correo bloquea sin revisar la contraseña', async () => {
      const { service, prisma } = crear();
      const passwordHash = await hashPassword('clave-segura');
      prisma.usuario.findUnique.mockResolvedValue({ id: 'usr-1', passwordHash, activo: true });
      const malo = { email: 'pedro@colmado.do', password: 'otra' };

      for (let i = 0; i < 5; i++) {
        expect(await codigoDe(service.login(malo, '10.0.0.1'))).toBe('CREDENCIALES_INVALIDAS');
      }
      prisma.usuario.findUnique.mockClear();

      expect(await codigoDe(service.login({ ...malo, password: 'clave-segura' }, '10.0.0.2'))).toBe(
        'DEMASIADOS_INTENTOS',
      );
      expect(prisma.usuario.findUnique).not.toHaveBeenCalled();
    });

    it('entrar bien borra los fallos del correo', async () => {
      const { service, prisma, limites } = crear();
      const passwordHash = await hashPassword('clave-segura');
      prisma.usuario.findUnique.mockImplementation(({ select }: { select: object }) =>
        Promise.resolve(
          'negocio' in select ? USUARIO : { id: 'usr-1', passwordHash, activo: true },
        ),
      );
      const exito = jest.spyOn(limites, 'registrarExito');

      await codigoDe(service.login({ email: 'pedro@colmado.do', password: 'otra' }));
      await service.login({ email: 'pedro@colmado.do', password: 'clave-segura' });

      expect(exito).toHaveBeenCalledWith('pedro@colmado.do');
    });
  });

  describe('refrescar', () => {
    it('si el usuario fue desactivado, cierra todas sus sesiones', async () => {
      const { service, prisma, refresh } = crear();
      refresh.consumir.mockResolvedValue('usr-1');
      prisma.usuario.findUnique.mockResolvedValue({ ...USUARIO, activo: false });

      expect(await codigoDe(service.refrescar('token'))).toBe('USUARIO_INACTIVO');
      expect(refresh.revocarTodos).toHaveBeenCalledWith('usr-1');
    });
  });

  describe('yo', () => {
    it('busca el usuario dentro del negocio de la sesión', async () => {
      const { service, prisma } = crear();
      prisma.usuario.findFirst.mockResolvedValue(USUARIO);

      await service.yo({ usuarioId: 'usr-1', negocioId: 'neg-1', rol: 'DUENO' });

      expect(prisma.usuario.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'usr-1', negocioId: 'neg-1' } }),
      );
    });

    it('responde 401 si el usuario ya no existe o está inactivo', async () => {
      const { service, prisma } = crear();
      prisma.usuario.findFirst.mockResolvedValue(null);

      expect(await codigoDe(service.yo({ usuarioId: 'x', negocioId: 'y', rol: 'DUENO' }))).toBe(
        'NO_AUTENTICADO',
      );
    });
  });
});
