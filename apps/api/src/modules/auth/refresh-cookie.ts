import type { CookieOptions, Request, Response } from 'express';
import type { Env } from '../../config/env';
import type { RefreshEmitido } from './refresh-token.service';

export const COOKIE_REFRESH = 'cuadre_refresh';

/** La cookie solo viaja a las rutas de auth: el resto de la API no la ve. */
const RUTA_COOKIE = '/api/auth';

export function opcionesCookie(env: Pick<Env, 'NODE_ENV' | 'COOKIE_SAMESITE'>): CookieOptions {
  return {
    httpOnly: true,
    sameSite: env.COOKIE_SAMESITE,
    // SameSite=None exige Secure; en producción siempre va por HTTPS.
    secure: env.NODE_ENV === 'production' || env.COOKIE_SAMESITE === 'none',
    path: RUTA_COOKIE,
  };
}

export function ponerCookieRefresh(
  res: Response,
  refresh: RefreshEmitido,
  opciones: CookieOptions,
) {
  res.cookie(COOKIE_REFRESH, refresh.token, { ...opciones, expires: refresh.expiraEn });
}

export function borrarCookieRefresh(res: Response, opciones: CookieOptions) {
  res.clearCookie(COOKIE_REFRESH, opciones);
}

export function leerCookieRefresh(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const valor = cookies?.[COOKIE_REFRESH];
  return typeof valor === 'string' && valor !== '' ? valor : undefined;
}
