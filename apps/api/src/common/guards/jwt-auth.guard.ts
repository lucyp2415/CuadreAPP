import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Rol } from '@cuadre/shared';
import type { AccessTokenPayload, RequestAutenticada } from '../auth/usuario-token';
import { ES_PUBLICO } from '../decorators/auth.decorators';
import { AppException } from '../errors/app.exception';

const ROLES_VALIDOS: readonly string[] = Object.values(Rol);

function esPayloadValido(valor: unknown): valor is AccessTokenPayload {
  if (typeof valor !== 'object' || valor === null) return false;
  const { sub, negocioId, rol } = valor as Record<string, unknown>;
  return (
    typeof sub === 'string' &&
    typeof negocioId === 'string' &&
    typeof rol === 'string' &&
    ROLES_VALIDOS.includes(rol)
  );
}

/**
 * Guard global: toda ruta exige un access token válido (`Authorization: Bearer …`) salvo las
 * marcadas con `@Publico()`. Deja el usuario en `req.usuario`, de donde lo leen
 * `@NegocioActual()` y `@UsuarioActual()`.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const publico = this.reflector.getAllAndOverride<boolean | undefined>(ES_PUBLICO, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (publico) return true;

    const req = context.switchToHttp().getRequest<RequestAutenticada>();
    const [tipo, token] = req.headers.authorization?.split(' ') ?? [];
    if (tipo !== 'Bearer' || !token) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'NO_AUTENTICADO',
        'Inicia sesión para continuar.',
      );
    }

    let payload: unknown;
    try {
      // El secreto y el algoritmo (HS256) se configuran en JwtModule (AuthModule).
      payload = await this.jwt.verifyAsync(token);
    } catch (error) {
      const vencido = error instanceof Error && error.name === 'TokenExpiredError';
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        vencido ? 'SESION_VENCIDA' : 'NO_AUTENTICADO',
        vencido ? 'Tu sesión se venció. Entra de nuevo.' : 'Inicia sesión para continuar.',
      );
    }
    if (!esPayloadValido(payload)) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'NO_AUTENTICADO',
        'Inicia sesión para continuar.',
      );
    }

    req.usuario = { usuarioId: payload.sub, negocioId: payload.negocioId, rol: payload.rol };
    return true;
  }
}
