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
  type ActualizarVendedor,
  actualizarVendedorSchema,
  type CrearVendedor,
  crearVendedorSchema,
  type Vendedor,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { NegocioActual, Roles, UsuarioActual } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApiZodBody } from '../../common/swagger/zod-openapi';
import { VendedoresService } from './vendedores.service';

class VendedorDto implements Vendedor {
  @ApiProperty({ example: 'clx0vendedor000000000000' }) id: string;
  @ApiProperty({ example: 'María Gómez' }) nombre: string;
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 500,
    description: 'Centésimas de punto (500 = 5 %). null para el cajero.',
  })
  comisionPct: number | null;
  @ApiProperty({ example: true }) activo: boolean;
}

@ApiTags('Vendedores')
@ApiBearerAuth()
@Controller('vendedores')
export class VendedoresController {
  constructor(private readonly vendedores: VendedoresService) {}

  @Get()
  @ApiOperation({
    summary: 'Vendedores del negocio',
    description: 'El dueño ve todos con su comisión; el cajero solo los activos, sin comisión.',
  })
  @ApiOkResponse({ type: [VendedorDto] })
  listar(@UsuarioActual() actual: UsuarioToken): Promise<Vendedor[]> {
    return this.vendedores.listar(actual);
  }

  @Post()
  @Roles('DUENO')
  @ApiOperation({ summary: 'Agregar un vendedor (solo el dueño)' })
  @ApiZodBody(crearVendedorSchema)
  @ApiCreatedResponse({ type: VendedorDto })
  crear(
    @NegocioActual() negocioId: string,
    @Body(new ZodValidationPipe(crearVendedorSchema)) datos: CrearVendedor,
  ): Promise<Vendedor> {
    return this.vendedores.crear(negocioId, datos);
  }

  @Patch(':id')
  @Roles('DUENO')
  @ApiOperation({
    summary: 'Cambiar nombre, comisión o activar/desactivar un vendedor (solo el dueño)',
    description: 'La comisión nueva vale para las ventas siguientes; las anteriores no cambian.',
  })
  @ApiZodBody(actualizarVendedorSchema)
  @ApiOkResponse({ type: VendedorDto })
  actualizar(
    @NegocioActual() negocioId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(actualizarVendedorSchema)) datos: ActualizarVendedor,
  ): Promise<Vendedor> {
    return this.vendedores.actualizar(negocioId, id, datos);
  }
}
