import { ApiProperty } from '@nestjs/swagger';

export interface HealthStatus {
  estado: 'ok';
  baseDeDatos: 'ok';
  hora: string;
}

/** Forma de la respuesta para Swagger. */
export class HealthResponseDto implements HealthStatus {
  @ApiProperty({ example: 'ok' })
  estado!: 'ok';

  @ApiProperty({ example: 'ok', description: 'Estado de la conexión con PostgreSQL.' })
  baseDeDatos!: 'ok';

  @ApiProperty({ example: '2026-12-03T22:00:00.000Z', description: 'Hora del servidor (UTC).' })
  hora!: string;
}

export class ApiErrorDto {
  @ApiProperty({ example: 503 })
  statusCode!: number;

  @ApiProperty({ example: 'La base de datos no responde.' })
  message!: string;

  @ApiProperty({ example: 'BASE_DE_DATOS_NO_DISPONIBLE' })
  code!: string;
}
