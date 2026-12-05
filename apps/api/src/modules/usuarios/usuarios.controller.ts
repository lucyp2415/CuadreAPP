import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import {
  type ActualizarUsuario,
  actualizarUsuarioSchema,
  type CrearUsuario,
  crearUsuarioSchema,
  Rol,
  type UsuarioNegocio,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { NegocioActual, Roles, UsuarioActual } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApiZodBody } from '../../common/swagger/zod-openapi';
import { UsuariosService } from './usuarios.service';

class UsuarioNegocioDto implements UsuarioNegocio {
  @ApiProperty({ example: 'clx0usuario0000000000000' })
  id: string;

  @ApiProperty({ example: 'Juan Pérez' })
  nombre: string;

  @ApiProperty({ example: 'juan@colmado.do' })
  email: string;

  @ApiProperty({ enum: Object.values(Rol), example: Rol.CAJERO })
  rol: Rol;

  @ApiProperty({ example: true })
  activo: boolean;
}

@ApiTags('Usuarios')
@ApiBearerAuth()
@Roles('DUENO')
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuarios: UsuariosService) {}

  @Get()
  @ApiOperation({ summary: 'Usuarios del negocio (solo el dueño)' })
  @ApiOkResponse({ type: [UsuarioNegocioDto] })
  listar(@NegocioActual() negocioId: string): Promise<UsuarioNegocio[]> {
    return this.usuarios.listar(negocioId);
  }

  @Post()
  @ApiOperation({ summary: 'Agregar un usuario (cajero o dueño) al negocio' })
  @ApiZodBody(crearUsuarioSchema)
  @ApiCreatedResponse({ type: UsuarioNegocioDto })
  crear(
    @NegocioActual() negocioId: string,
    @Body(new ZodValidationPipe(crearUsuarioSchema)) datos: CrearUsuario,
  ): Promise<UsuarioNegocio> {
    return this.usuarios.crear(negocioId, datos);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Cambiar un usuario del negocio',
    description:
      'Solo cambia lo enviado. Desactivarlo o ponerle contraseña nueva cierra sus sesiones. ' +
      'Nadie puede desactivarse ni quitarse el rol de dueño a sí mismo.',
  })
  @ApiZodBody(actualizarUsuarioSchema)
  @ApiOkResponse({ type: UsuarioNegocioDto })
  actualizar(
    @UsuarioActual() actual: UsuarioToken,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(actualizarUsuarioSchema)) datos: ActualizarUsuario,
  ): Promise<UsuarioNegocio> {
    return this.usuarios.actualizar(actual, id, datos);
  }
}
