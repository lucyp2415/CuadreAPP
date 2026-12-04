import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { Env } from '../../config/env';
import { AppException } from '../errors/app.exception';

/** Orígenes permitidos según `CORS_ORIGIN` (lista separada por coma). */
export function origenesPermitidos(config: ConfigService<Env, true>): string[] {
  return config
    .get('CORS_ORIGIN', { infer: true })
    .split(',')
    .map((origen) => origen.trim())
    .filter(Boolean);
}

/**
 * Protección CSRF para las rutas que usan la cookie del refresh token (refresh y logout):
 * si el navegador manda `Origin`, tiene que ser la web de Cuadre. Los clientes que no son
 * navegador (tests, curl) no mandan `Origin` y no pueden leer cookies ajenas.
 */
@Injectable()
export class OrigenPermitidoGuard implements CanActivate {
  private readonly permitidos: string[];

  constructor(config: ConfigService<Env, true>) {
    this.permitidos = origenesPermitidos(config);
  }

  canActivate(context: ExecutionContext): boolean {
    const { origin } = context.switchToHttp().getRequest<Request>().headers;
    if (origin === undefined || this.permitidos.includes(origin)) return true;
    throw new AppException(
      HttpStatus.FORBIDDEN,
      'ORIGEN_NO_PERMITIDO',
      'Esta solicitud no viene de la app de Cuadre.',
    );
  }
}
