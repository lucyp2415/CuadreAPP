import type { Rol } from '@cuadre/shared';
import type { Request } from 'express';

/** Lo que viaja dentro del access token (JWT) y queda en `req.usuario` tras el guard. */
export interface UsuarioToken {
  usuarioId: string;
  negocioId: string;
  rol: Rol;
}

/** Contenido firmado del access token. `sub` es el id del usuario. */
export interface AccessTokenPayload {
  sub: string;
  negocioId: string;
  rol: Rol;
}

export interface RequestAutenticada extends Request {
  usuario?: UsuarioToken;
}
