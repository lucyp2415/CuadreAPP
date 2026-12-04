import { createHash, randomUUID } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AppException } from '../../common/errors/app.exception';
import type { Env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';

/** Duración del refresh token. Cada uso lo rota: la sesión dura mientras se use la app. */
export const REFRESH_TTL_DIAS = 30;
const REFRESH_TTL_MS = REFRESH_TTL_DIAS * 24 * 60 * 60 * 1000;

export interface RefreshEmitido {
  token: string;
  expiraEn: Date;
}

function sha256(texto: string): string {
  return createHash('sha256').update(texto).digest('hex');
}

const sesionVencida = () =>
  new AppException(
    HttpStatus.UNAUTHORIZED,
    'SESION_VENCIDA',
    'Tu sesión se venció. Entra de nuevo.',
  );

/**
 * Refresh tokens rotativos: JWT firmado con `JWT_REFRESH_SECRET` cuyo `jti` apunta a una fila
 * de `RefreshToken`. En BD solo se guarda el SHA-256 del token. Cada uso revoca el token y
 * emite otro; si llega uno ya revocado (posible robo), se cierran todas las sesiones del usuario.
 */
@Injectable()
export class RefreshTokenService {
  private readonly logger = new Logger(RefreshTokenService.name);
  private readonly secreto: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    config: ConfigService<Env, true>,
  ) {
    this.secreto = config.get('JWT_REFRESH_SECRET', { infer: true });
  }

  async emitir(usuarioId: string): Promise<RefreshEmitido> {
    const id = randomUUID();
    const expiraEn = new Date(Date.now() + REFRESH_TTL_MS);
    const token = await this.jwt.signAsync(
      { sub: usuarioId },
      {
        secret: this.secreto,
        jwtid: id,
        expiresIn: REFRESH_TTL_MS / 1000, // segundos
        algorithm: 'HS256',
      },
    );
    await this.prisma.refreshToken.create({
      data: { id, usuarioId, hash: sha256(token), expiraEn },
    });
    return { token, expiraEn };
  }

  /** Valida el token, lo revoca y devuelve el usuario dueño. Lanza 401 si no sirve. */
  async consumir(token: string | undefined): Promise<string> {
    if (!token) throw sesionVencida();

    const payload = await this.verificar(token);
    if (!payload) throw sesionVencida();

    const registro = await this.prisma.refreshToken.findUnique({ where: { id: payload.jti } });
    if (registro?.usuarioId !== payload.sub || registro.hash !== sha256(token)) {
      throw sesionVencida();
    }
    if (registro.expiraEn <= new Date()) throw sesionVencida();

    // updateMany con revocado=false hace la revocación atómica: si dos solicitudes usan el
    // mismo token a la vez, solo una gana.
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id: registro.id, revocado: false },
      data: { revocado: true },
    });
    if (count === 0) {
      this.logger.warn(
        `Refresh token reutilizado (usuario ${registro.usuarioId}); se cierran sus sesiones.`,
      );
      await this.revocarTodos(registro.usuarioId);
      throw sesionVencida();
    }
    return registro.usuarioId;
  }

  /** Cierra la sesión de este token (logout). No falla si el token ya no sirve. */
  async revocar(token: string | undefined): Promise<void> {
    if (!token) return;
    const payload = await this.verificar(token);
    if (!payload) return;
    await this.prisma.refreshToken.updateMany({
      where: { id: payload.jti, usuarioId: payload.sub, hash: sha256(token) },
      data: { revocado: true },
    });
  }

  async revocarTodos(usuarioId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { usuarioId, revocado: false },
      data: { revocado: true },
    });
  }

  /**
   * Borra los tokens vencidos del usuario para que la tabla no crezca sin fin. Los revocados
   * se conservan hasta vencer: sirven para detectar que alguien reusa un token robado.
   */
  async limpiarVencidos(usuarioId: string): Promise<void> {
    await this.prisma.refreshToken.deleteMany({
      where: { usuarioId, expiraEn: { lte: new Date() } },
    });
  }

  private async verificar(token: string): Promise<{ sub: string; jti: string } | null> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: unknown; jti?: unknown }>(token, {
        secret: this.secreto,
        algorithms: ['HS256'],
      });
      return typeof payload.sub === 'string' && typeof payload.jti === 'string'
        ? { sub: payload.sub, jti: payload.jti }
        : null;
    } catch {
      return null;
    }
  }
}
