import { HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Login, Registro, SesionRespuesta, Yo } from '@cuadre/shared';
import type { AccessTokenPayload, UsuarioToken } from '../../common/auth/usuario-token';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { NEGOCIO_SELECT } from '../negocios/negocio.select';
import { LimiteIntentosService } from './limite-intentos.service';
import { hashPassword, obtenerHashSenuelo, verificarPassword } from './password';
import { type RefreshEmitido, RefreshTokenService } from './refresh-token.service';

/** Resultado de abrir o renovar una sesión: el cuerpo de la respuesta y el refresh para la cookie. */
export interface SesionEmitida {
  sesion: SesionRespuesta;
  refresh: RefreshEmitido;
}

const USUARIO_SELECT = {
  id: true,
  nombre: true,
  email: true,
  rol: true,
  activo: true,
  negocioId: true,
  negocio: { select: NEGOCIO_SELECT },
} as const;

const credencialesInvalidas = () =>
  new AppException(
    HttpStatus.UNAUTHORIZED,
    'CREDENCIALES_INVALIDAS',
    'El correo o la contraseña no coinciden.',
  );

const usuarioInactivo = () =>
  new AppException(
    HttpStatus.FORBIDDEN,
    'USUARIO_INACTIVO',
    'Tu usuario está desactivado. Habla con el dueño del negocio.',
  );

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly limites: LimiteIntentosService,
  ) {}

  /** Crea el negocio y su usuario dueño en una sola transacción, y abre la sesión. */
  async registro(datos: Registro): Promise<SesionEmitida> {
    const existe = await this.prisma.usuario.findUnique({
      where: { email: datos.email },
      select: { id: true },
    });
    if (existe) throw this.emailEnUso();

    const passwordHash = await hashPassword(datos.password);
    let usuarioId: string;
    try {
      const negocio = await this.prisma.negocio.create({
        data: {
          nombre: datos.nombreNegocio,
          usuarios: {
            create: { nombre: datos.nombre, email: datos.email, passwordHash, rol: 'DUENO' },
          },
        },
        select: { usuarios: { select: { id: true } } },
      });
      const [usuario] = negocio.usuarios;
      if (!usuario) throw new Error('El registro no creó el usuario dueño');
      usuarioId = usuario.id;
    } catch (error) {
      // Dos registros simultáneos con el mismo correo: gana el primero.
      if (esViolacionUnica(error)) throw this.emailEnUso();
      throw error;
    }
    return this.abrirSesion(usuarioId);
  }

  /** @param ip IP del cliente, para limitar los intentos fallidos (ver `LimiteIntentosService`). */
  async login(datos: Login, ip?: string): Promise<SesionEmitida> {
    this.limites.verificar(ip, datos.email);

    const usuario = await this.prisma.usuario.findUnique({
      where: { email: datos.email },
      select: { id: true, passwordHash: true, activo: true },
    });
    // Sin usuario se verifica igual contra un hash señuelo: misma demora, no delata correos.
    const valida = await verificarPassword(
      datos.password,
      usuario?.passwordHash ?? (await obtenerHashSenuelo()),
    );
    if (!usuario || !valida) {
      this.limites.registrarFallo(ip, datos.email);
      throw credencialesInvalidas();
    }
    this.limites.registrarExito(datos.email);
    if (!usuario.activo) throw usuarioInactivo();

    await this.refreshTokens.limpiarVencidos(usuario.id);
    return this.abrirSesion(usuario.id);
  }

  /** Rota el refresh token de la cookie y entrega un access token nuevo. */
  async refrescar(token: string | undefined): Promise<SesionEmitida> {
    const usuarioId = await this.refreshTokens.consumir(token);
    return this.abrirSesion(usuarioId);
  }

  async logout(token: string | undefined): Promise<void> {
    await this.refreshTokens.revocar(token);
  }

  /** Usuario y negocio de la sesión actual, leídos de la BD (no del token). */
  async yo(actual: UsuarioToken): Promise<Yo> {
    const usuario = await this.prisma.usuario.findFirst({
      where: { id: actual.usuarioId, negocioId: actual.negocioId },
      select: USUARIO_SELECT,
    });
    if (!usuario?.activo) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'NO_AUTENTICADO',
        'Inicia sesión para continuar.',
      );
    }
    return aYo(usuario);
  }

  private async abrirSesion(usuarioId: string): Promise<SesionEmitida> {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: USUARIO_SELECT,
    });
    if (!usuario) throw credencialesInvalidas();
    if (!usuario.activo) {
      await this.refreshTokens.revocarTodos(usuario.id);
      throw usuarioInactivo();
    }

    const payload: AccessTokenPayload = {
      sub: usuario.id,
      negocioId: usuario.negocioId,
      rol: usuario.rol,
    };
    const [accessToken, refresh] = await Promise.all([
      this.jwt.signAsync(payload),
      this.refreshTokens.emitir(usuario.id),
    ]);
    return { sesion: { accessToken, ...aYo(usuario) }, refresh };
  }

  private emailEnUso(): AppException {
    return new AppException(
      HttpStatus.CONFLICT,
      'EMAIL_EN_USO',
      'Ya hay una cuenta con ese correo. Entra con ella o usa otro correo.',
    );
  }
}

function aYo(usuario: {
  id: string;
  nombre: string;
  email: string;
  rol: Yo['usuario']['rol'];
  negocio: Yo['negocio'];
}): Yo {
  const { id, nombre, email, rol, negocio } = usuario;
  return { usuario: { id, nombre, email, rol }, negocio };
}

function esViolacionUnica(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
