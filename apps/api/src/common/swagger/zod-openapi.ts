import { ApiBody, type SchemaObject } from '@nestjs/swagger';
import { z } from 'zod';

/** Documenta en Swagger el cuerpo de una ruta a partir del mismo esquema Zod que la valida. */
export function ApiZodBody(schema: z.ZodType, description?: string) {
  return ApiBody({
    description,
    schema: z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'input' }) as SchemaObject,
  });
}
