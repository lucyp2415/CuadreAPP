import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  type AbonoRespuesta,
  type AnularAbono,
  anularAbonoSchema,
  type CrearAbono,
  crearAbonoSchema,
  type ListaDeudores,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { NegocioActual, Roles, UsuarioActual } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApiZodBody } from '../../common/swagger/zod-openapi';
import { AbonoRespuestaDto, ListaDeudoresDto } from '../clientes/clientes.dto';
import { FiadoService } from './fiado.service';

@ApiTags('Fiado')
@ApiBearerAuth()
@Controller('fiado')
export class FiadoController {
  constructor(private readonly fiado: FiadoService) {}

  @Get('deudores')
  @ApiOperation({ summary: 'Clientes que deben, del que más debe al que menos' })
  @ApiOkResponse({ type: ListaDeudoresDto })
  deudores(@NegocioActual() negocioId: string): Promise<ListaDeudores> {
    return this.fiado.deudores(negocioId);
  }

  @Post('abonos')
  @ApiOperation({
    summary: 'Registrar un abono al fiado de un cliente',
    description:
      'No puede ser mayor que el saldo (409 ABONO_MAYOR_QUE_SALDO) ni pagarse fiado. ' +
      'Responde el saldo que queda.',
  })
  @ApiZodBody(crearAbonoSchema)
  @ApiCreatedResponse({ type: AbonoRespuestaDto })
  abonar(
    @UsuarioActual() actual: UsuarioToken,
    @Body(new ZodValidationPipe(crearAbonoSchema)) datos: CrearAbono,
  ): Promise<AbonoRespuesta> {
    return this.fiado.abonar(actual, datos);
  }

  @Post('abonos/:id/anular')
  @Roles('DUENO')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Anular un abono con motivo (solo el dueño; queda auditado)',
    description:
      'El abono se conserva marcado como anulado: ya no baja el saldo ni cuenta en la caja abierta. ' +
      'Responde el saldo que queda. Si ya estaba anulado: 409 ABONO_YA_ANULADO.',
  })
  @ApiZodBody(anularAbonoSchema)
  @ApiOkResponse({ type: AbonoRespuestaDto })
  anular(
    @UsuarioActual() actual: UsuarioToken,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(anularAbonoSchema)) datos: AnularAbono,
  ): Promise<AbonoRespuesta> {
    return this.fiado.anularAbono(actual, id, datos);
  }
}
