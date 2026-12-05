import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  type AnularVenta,
  anularVentaSchema,
  type CrearVenta,
  crearVentaSchema,
  type ListarVentas,
  listarVentasSchema,
  type ListaVentas,
  type VentaDatos,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { Roles, UsuarioActual } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApiZodBody } from '../../common/swagger/zod-openapi';
import { ListaVentasDto, VentaDto } from './ventas.dto';
import { VentasService } from './ventas.service';

@ApiTags('Ventas')
@ApiBearerAuth()
@Controller('ventas')
export class VentasController {
  constructor(private readonly ventas: VentasService) {}

  @Post()
  @ApiOperation({
    summary: 'Registrar una venta',
    description:
      'El backend toma precios e ITBIS de la BD, calcula subtotal, ITBIS, total y devuelta, ' +
      'descuenta existencias y numera la venta, todo en una transacción.',
  })
  @ApiZodBody(crearVentaSchema)
  @ApiCreatedResponse({ type: VentaDto })
  crear(
    @UsuarioActual() actual: UsuarioToken,
    @Body(new ZodValidationPipe(crearVentaSchema)) datos: CrearVenta,
  ): Promise<VentaDatos> {
    return this.ventas.crear(actual, datos);
  }

  @Get()
  @ApiOperation({
    summary:
      'Ventas de un rango de días (hora de Santo Domingo), de la más reciente a la más vieja',
    description: '`desde` y `hasta` son `AAAA-MM-DD`, inclusive. `resumen` no suma las anuladas.',
  })
  @ApiOkResponse({ type: ListaVentasDto })
  listar(
    @UsuarioActual() actual: UsuarioToken,
    @Query(new ZodValidationPipe(listarVentasSchema)) query: ListarVentas,
  ): Promise<ListaVentas> {
    return this.ventas.listar(actual, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Una venta con sus líneas (para el ticket)' })
  @ApiOkResponse({ type: VentaDto })
  obtener(@UsuarioActual() actual: UsuarioToken, @Param('id') id: string): Promise<VentaDatos> {
    return this.ventas.obtener(actual, id);
  }

  @Post(':id/anular')
  @Roles('DUENO')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Anular una venta (solo el dueño)',
    description: 'No la borra: queda ANULADA con su motivo, devuelve existencias y se audita.',
  })
  @ApiZodBody(anularVentaSchema)
  @ApiOkResponse({ type: VentaDto })
  anular(
    @UsuarioActual() actual: UsuarioToken,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(anularVentaSchema)) datos: AnularVenta,
  ): Promise<VentaDatos> {
    return this.ventas.anular(actual, id, datos);
  }
}
