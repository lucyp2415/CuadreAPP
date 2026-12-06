import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import {
  type GuardarRangosComision,
  guardarRangosComisionSchema,
  type RangoComision,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { NegocioActual, Roles, UsuarioActual } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApiZodBody } from '../../common/swagger/zod-openapi';
import { VendedoresService } from './vendedores.service';

class RangoComisionDto implements RangoComision {
  @ApiProperty({ description: 'Desde cuánto vendido en el período, en centavos', example: 0 })
  desde: number;
  @ApiProperty({ description: 'Centésimas de punto (500 = 5 %)', example: 300 })
  comisionPct: number;
}

@ApiTags('Vendedores')
@ApiBearerAuth()
@Controller('comisiones')
@Roles('DUENO')
export class ComisionesController {
  constructor(private readonly vendedores: VendedoresService) {}

  @Get('rangos')
  @ApiOperation({
    summary: 'Rangos de comisión por venta (solo el dueño)',
    description: 'Vacía si el negocio usa el porcentaje fijo de cada vendedor.',
  })
  @ApiOkResponse({ type: [RangoComisionDto] })
  rangos(@NegocioActual() negocioId: string): Promise<RangoComision[]> {
    return this.vendedores.rangos(negocioId);
  }

  @Put('rangos')
  @ApiOperation({
    summary: 'Guardar la tabla de rangos de comisión (solo el dueño)',
    description:
      'Reemplaza la tabla completa. Con rangos, el reporte calcula la comisión con lo vendido ' +
      'en el período: el % del rango alcanzado sobre todo lo vendido. Lista vacía = % fijo.',
  })
  @ApiZodBody(guardarRangosComisionSchema)
  @ApiOkResponse({ type: [RangoComisionDto] })
  guardar(
    @UsuarioActual() actual: UsuarioToken,
    @Body(new ZodValidationPipe(guardarRangosComisionSchema)) datos: GuardarRangosComision,
  ): Promise<RangoComision[]> {
    return this.vendedores.guardarRangos(actual, datos);
  }
}
