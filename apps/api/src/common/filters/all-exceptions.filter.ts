import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiError } from '@cuadre/shared';
import type { Response } from 'express';
import { AppException } from '../errors/app.exception';

/** Código y mensaje en español por defecto para cada estado HTTP. */
const POR_ESTADO: Partial<Record<number, { code: string; message: string }>> = {
  400: { code: 'SOLICITUD_INVALIDA', message: 'Revisa los datos que enviaste.' },
  401: { code: 'NO_AUTENTICADO', message: 'Inicia sesión para continuar.' },
  403: { code: 'SIN_PERMISO', message: 'No tienes permiso para hacer esto.' },
  404: { code: 'NO_ENCONTRADO', message: 'No encontramos lo que buscas.' },
  405: { code: 'METODO_NO_PERMITIDO', message: 'Esta acción no está permitida aquí.' },
  409: { code: 'CONFLICTO', message: 'Esto choca con datos que ya existen.' },
  413: { code: 'DEMASIADO_GRANDE', message: 'Lo que enviaste es demasiado grande.' },
  422: { code: 'DATOS_INVALIDOS', message: 'Revisa los datos que enviaste.' },
  429: {
    code: 'DEMASIADAS_SOLICITUDES',
    message: 'Vas muy rápido. Espera un momento y vuelve a intentarlo.',
  },
  503: {
    code: 'SERVICIO_NO_DISPONIBLE',
    message: 'El servicio no está disponible ahora mismo. Intenta de nuevo en un momento.',
  },
};
const ERROR_INTERNO = {
  code: 'ERROR_INTERNO',
  message: 'Algo salió mal de nuestro lado. Intenta de nuevo en un momento.',
};

/** Errores conocidos de Prisma que se traducen a respuestas útiles. */
const POR_CODIGO_PRISMA: Partial<Record<string, ApiError>> = {
  P2002: { statusCode: 409, code: 'DUPLICADO', message: 'Ya existe un registro con esos datos.' },
  P2025: { statusCode: 404, code: 'NO_ENCONTRADO', message: 'No encontramos lo que buscas.' },
};

function codigoPrisma(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined;
  const { code } = error;
  return typeof code === 'string' && /^P\d{4}$/.test(code) ? code : undefined;
}

/**
 * Filtro global: toda respuesta de error sale como `{ statusCode, message, code }` en español
 * (sección 5). Solo `AppException` conserva su mensaje; el resto usa el mensaje por estado,
 * porque los de Nest y Express vienen en inglés.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const body = this.toApiError(exception);
    if (body.statusCode >= 500) {
      this.logger.error(
        exception instanceof Error ? (exception.stack ?? exception.message) : String(exception),
      );
    }
    response.status(body.statusCode).json(body);
  }

  toApiError(exception: unknown): ApiError {
    if (exception instanceof AppException) {
      return {
        statusCode: exception.getStatus(),
        code: exception.code,
        message: exception.message,
      };
    }
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const porDefecto =
        POR_ESTADO[statusCode] ?? (statusCode >= 500 ? ERROR_INTERNO : POR_ESTADO[400]);
      return { statusCode, ...(porDefecto ?? ERROR_INTERNO) };
    }
    const prisma = codigoPrisma(exception);
    const conocido = prisma ? POR_CODIGO_PRISMA[prisma] : undefined;
    if (conocido) return conocido;
    return { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, ...ERROR_INTERNO };
  }
}
