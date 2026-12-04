import {
  createParamDecorator,
  type ExecutionContext,
  InternalServerErrorException,
  SetMetadata,
} from '@nestjs/common';
import type { Rol } from '@cuadre/shared';
import type { RequestAutenticada, UsuarioToken } from '../auth/usuario-token';

export const ES_PUBLICO = 'cuadre:publico';
export const ROLES = 'cuadre:roles';

/** La ruta no exige sesión (registro, login, refresh, health). Todo lo demás la exige. */
export const Publico = () => SetMetadata(ES_PUBLICO, true);

/** Solo estos roles pueden usar la ruta. Sin `@Roles`, cualquier usuario autenticado puede. */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES, roles);

function usuarioDe(ctx: ExecutionContext): UsuarioToken {
  const { usuario } = ctx.switchToHttp().getRequest<RequestAutenticada>();
  // Solo pasa si se usa el decorador en una ruta @Publico(): es un error de programación.
  if (!usuario) throw new InternalServerErrorException('Ruta sin usuario autenticado');
  return usuario;
}

/**
 * Id del negocio del usuario autenticado. **Toda consulta a datos del negocio se filtra con
 * este valor**; nunca con un id que venga en la URL o en el cuerpo.
 */
export const NegocioActual = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): string => usuarioDe(ctx).negocioId,
);

/** Usuario autenticado completo (`usuarioId`, `negocioId`, `rol`). */
export const UsuarioActual = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UsuarioToken => usuarioDe(ctx),
);
