import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type ActualizarNegocio, actualizarNegocioSchema, type NegocioDatos } from '@cuadre/shared';
import { NegocioActual, Roles } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApiZodBody } from '../../common/swagger/zod-openapi';
import { NegocioDto } from '../auth/auth.dto';
import { NegociosService } from './negocios.service';

@ApiTags('Negocio')
@ApiBearerAuth()
@Controller('negocio')
export class NegociosController {
  constructor(private readonly negocios: NegociosService) {}

  @Get()
  @ApiOperation({ summary: 'Datos del negocio (aparecen en el ticket)' })
  @ApiOkResponse({ type: NegocioDto })
  obtener(@NegocioActual() negocioId: string): Promise<NegocioDatos> {
    return this.negocios.obtener(negocioId);
  }

  @Patch()
  @Roles('DUENO')
  @ApiOperation({
    summary: 'Cambiar los datos y ajustes del negocio (solo el dueño)',
    description: 'Solo cambia los campos enviados. Un texto vacío borra el dato.',
  })
  @ApiZodBody(actualizarNegocioSchema)
  @ApiOkResponse({ type: NegocioDto })
  actualizar(
    @NegocioActual() negocioId: string,
    @Body(new ZodValidationPipe(actualizarNegocioSchema)) datos: ActualizarNegocio,
  ): Promise<NegocioDatos> {
    return this.negocios.actualizar(negocioId, datos);
  }
}
