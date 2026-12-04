import { HttpStatus, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { AppException } from '../errors/app.exception';

/**
 * Valida y transforma el cuerpo (o query) con un esquema Zod de `@cuadre/shared`, el mismo que
 * usa el formulario en la web. Si falla, responde 400 `DATOS_INVALIDOS` con el primer mensaje.
 *
 * @example @Body(new ZodValidationPipe(loginSchema)) datos: Login
 */
export class ZodValidationPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.output<S> {
    const resultado = this.schema.safeParse(value);
    if (resultado.success) return resultado.data;

    const issue = resultado.error.issues[0];
    // Cuerpo ausente o que no es un objeto: el mensaje de Zod no le sirve a nadie.
    const mensaje =
      issue?.path.length === 0 && issue.code === 'invalid_type'
        ? 'Revisa los datos que enviaste.'
        : (issue?.message ?? 'Revisa los datos que enviaste.');
    throw new AppException(HttpStatus.BAD_REQUEST, 'DATOS_INVALIDOS', mensaje);
  }
}
