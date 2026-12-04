import { HttpException, type HttpStatus } from '@nestjs/common';

/**
 * Error de dominio con mensaje en español y un `code` estable que el frontend puede usar.
 * Lánzalo desde servicios y controladores en lugar de las excepciones genéricas de Nest.
 *
 * @example throw new AppException(HttpStatus.CONFLICT, 'CAJA_YA_ABIERTA', 'Ya hay una caja abierta.');
 */
export class AppException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: string,
    message: string,
  ) {
    super({ statusCode: status, message, code }, status);
  }
}
