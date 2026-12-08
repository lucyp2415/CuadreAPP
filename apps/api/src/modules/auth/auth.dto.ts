import { ApiProperty } from '@nestjs/swagger';
import {
  Rol,
  type NegocioDatos,
  type SesionRespuesta,
  type UsuarioSesion,
  type Yo,
} from '@cuadre/shared';

/**
 * Clases solo para documentar las respuestas en Swagger. La validación de entrada usa los
 * esquemas Zod de `@cuadre/shared`; los tipos reales también vienen de allí.
 */
export class NegocioDto implements NegocioDatos {
  @ApiProperty({ example: 'clx0negocio0000000000000' })
  id: string;

  @ApiProperty({ example: 'Colmado Don Pedro' })
  nombre: string;

  @ApiProperty({ type: String, nullable: true, example: '101234567' })
  rnc: string | null;

  @ApiProperty({ type: String, nullable: true, example: '809-555-1234' })
  telefono: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'C/ Duarte #12, Santiago' })
  direccion: string | null;

  @ApiProperty({ example: true })
  preciosIncluyenItbis: boolean;

  @ApiProperty({ example: true })
  permitirVentaSinStock: boolean;

  @ApiProperty({ example: 5, description: 'Días para cambios (0 = no sale en el ticket)' })
  diasCambio: number;

  @ApiProperty({ example: true, description: 'false = el fiado está apagado' })
  usaFiado: boolean;
}

export class UsuarioSesionDto implements UsuarioSesion {
  @ApiProperty({ example: 'clx0usuario0000000000000' })
  id: string;

  @ApiProperty({ example: 'Pedro Martínez' })
  nombre: string;

  @ApiProperty({ example: 'pedro@colmado.do' })
  email: string;

  @ApiProperty({ enum: Object.values(Rol), example: Rol.DUENO })
  rol: Rol;
}

export class YoDto implements Yo {
  @ApiProperty({ type: UsuarioSesionDto })
  usuario: UsuarioSesionDto;

  @ApiProperty({ type: NegocioDto })
  negocio: NegocioDto;
}

export class SesionRespuestaDto extends YoDto implements SesionRespuesta {
  @ApiProperty({ description: 'JWT de acceso (15 min). Envíalo en `Authorization: Bearer …`.' })
  accessToken: string;
}
