import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Rol } from '@cuadre/shared';
import type { RequestAutenticada } from '../auth/usuario-token';
import { ROLES } from '../decorators/auth.decorators';
import { AppException } from '../errors/app.exception';

/** Guard global que aplica `@Roles(...)`. Corre después de `JwtAuthGuard`. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Rol[] | undefined>(ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;

    const { usuario } = context.switchToHttp().getRequest<RequestAutenticada>();
    if (usuario && roles.includes(usuario.rol)) return true;

    throw new AppException(
      HttpStatus.FORBIDDEN,
      'SIN_PERMISO',
      roles.length === 1 && roles[0] === 'DUENO'
        ? 'Solo el dueño del negocio puede hacer esto.'
        : 'No tienes permiso para hacer esto.',
    );
  }
}
