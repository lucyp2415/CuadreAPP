import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiQuery, type SchemaObject } from '@nestjs/swagger';
import { z } from 'zod';

function aSchema(schema: z.ZodType): SchemaObject {
  return z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'input' }) as SchemaObject;
}

/** Documenta en Swagger el cuerpo de una ruta a partir del mismo esquema Zod que la valida. */
export function ApiZodBody(schema: z.ZodType, description?: string) {
  return ApiBody({ description, schema: aSchema(schema) });
}

/** Documenta cada parámetro de la query a partir del esquema Zod (un `z.object`). */
export function ApiZodQuery(schema: z.ZodObject) {
  const { properties = {}, required = [] } = aSchema(schema);
  return applyDecorators(
    ...Object.entries(properties).map(([name, propiedad]) =>
      ApiQuery({ name, required: required.includes(name), schema: propiedad as SchemaObject }),
    ),
  );
}
