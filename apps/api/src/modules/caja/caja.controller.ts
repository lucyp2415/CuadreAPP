import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import {
  type AbrirCaja,
  abrirCajaSchema,
  type CajaActual,
  type CajaConResumen,
  type CajaDatos,
  type CerrarCaja,
  cerrarCajaSchema,
  type HistorialCaja,
  historialCajaSchema,
  type ListaCajas,
  MetodoPago,
  type ResumenCaja,
  type VentasPorMetodo,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { NegocioActual, UsuarioActual } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApiZodBody } from '../../common/swagger/zod-openapi';
import { CajaService } from './caja.service';

class RefDto {
  @ApiProperty() id: string;
  @ApiProperty({ example: 'Rosa Peña' }) nombre: string;
}

class VentasPorMetodoDto implements VentasPorMetodo {
  @ApiProperty({ enum: Object.values(MetodoPago) }) metodo: MetodoPago;
  @ApiProperty() cantidad: number;
  @ApiProperty({ description: 'Centavos' }) total: number;
}

class ResumenCajaDto implements ResumenCaja {
  @ApiProperty({ description: 'Centavos' }) montoInicial: number;
  @ApiProperty({ description: 'Centavos' }) ventasEfectivo: number;
  @ApiProperty({ description: 'Centavos' }) abonosEfectivo: number;
  @ApiProperty({ description: 'Centavos' }) gastosEfectivo: number;
  @ApiProperty({ description: 'inicial + ventas efectivo + abonos efectivo − gastos efectivo' })
  efectivoEsperado: number;
  @ApiProperty({ type: [VentasPorMetodoDto] }) ventas: VentasPorMetodoDto[];
  @ApiProperty() cantidadVentas: number;
  @ApiProperty({ description: 'Centavos, todos los métodos' }) totalVentas: number;
  @ApiProperty({ description: 'Centavos, todos los métodos' }) totalGastos: number;
  @ApiProperty() cantidadAbonos: number;
  @ApiProperty() cantidadGastos: number;
}

class CajaDto implements CajaDatos {
  @ApiProperty() id: string;
  @ApiProperty({ enum: ['ABIERTA', 'CERRADA'] }) estado: 'ABIERTA' | 'CERRADA';
  @ApiProperty({ description: 'Centavos' }) montoInicial: number;
  @ApiProperty({ format: 'date-time' }) abiertaEn: string;
  @ApiProperty({ type: RefDto }) abiertaPor: RefDto;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) cerradaEn: string | null;
  @ApiProperty({ type: RefDto, nullable: true }) cerradaPor: RefDto | null;
  @ApiProperty({ type: Number, nullable: true }) efectivoEsperado: number | null;
  @ApiProperty({ type: Number, nullable: true }) efectivoContado: number | null;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'contado − esperado: positiva = sobrante, negativa = faltante',
  })
  diferencia: number | null;
}

class CajaConResumenDto extends CajaDto implements CajaConResumen {
  @ApiProperty({ type: ResumenCajaDto }) resumen: ResumenCajaDto;
}

class CajaActualDto implements CajaActual {
  @ApiProperty({ type: CajaConResumenDto, nullable: true }) caja: CajaConResumenDto | null;
}

class ListaCajasDto implements ListaCajas {
  @ApiProperty({ type: [CajaDto] }) cajas: CajaDto[];
  @ApiProperty({ type: String, nullable: true, description: 'Valor para `antesDe`' })
  siguiente: string | null;
}

@ApiTags('Caja')
@ApiBearerAuth()
@Controller('caja')
export class CajaController {
  constructor(private readonly caja: CajaService) {}

  @Get('actual')
  @ApiOperation({ summary: 'La caja abierta con su resumen en vivo (o null)' })
  @ApiOkResponse({ type: CajaActualDto })
  actual(@NegocioActual() negocioId: string): Promise<CajaActual> {
    return this.caja.actual(negocioId);
  }

  @Post('abrir')
  @ApiOperation({
    summary: 'Abrir la caja con un monto inicial (dueño y cajero)',
    description: 'Solo una caja abierta por negocio: si ya hay una responde 409 CAJA_YA_ABIERTA.',
  })
  @ApiZodBody(abrirCajaSchema)
  @ApiCreatedResponse({ type: CajaConResumenDto })
  abrir(
    @UsuarioActual() actual: UsuarioToken,
    @Body(new ZodValidationPipe(abrirCajaSchema)) datos: AbrirCaja,
  ): Promise<CajaConResumen> {
    return this.caja.abrir(actual, datos);
  }

  @Post('cerrar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cerrar la caja con el efectivo contado (dueño y cajero)',
    description: 'Guarda esperado, contado y diferencia. Sin caja abierta: 409 CAJA_NO_ABIERTA.',
  })
  @ApiZodBody(cerrarCajaSchema)
  @ApiOkResponse({ type: CajaConResumenDto })
  cerrar(
    @UsuarioActual() actual: UsuarioToken,
    @Body(new ZodValidationPipe(cerrarCajaSchema)) datos: CerrarCaja,
  ): Promise<CajaConResumen> {
    return this.caja.cerrar(actual, datos);
  }

  @Get('historial')
  @ApiOperation({ summary: 'Cajas cerradas, de la más reciente a la más vieja' })
  @ApiOkResponse({ type: ListaCajasDto })
  historial(
    @NegocioActual() negocioId: string,
    @Query(new ZodValidationPipe(historialCajaSchema)) query: HistorialCaja,
  ): Promise<ListaCajas> {
    return this.caja.historial(negocioId, query);
  }

  // Va después de 'actual' e 'historial' para no tapar esas rutas.
  @Get(':id')
  @ApiOperation({
    summary: 'Una caja con su resumen (para el recibo de cierre)',
    description:
      'El resumen se calcula con lo ligado a la caja; esperado, contado y diferencia son los guardados al cerrar.',
  })
  @ApiOkResponse({ type: CajaConResumenDto })
  obtener(@NegocioActual() negocioId: string, @Param('id') id: string): Promise<CajaConResumen> {
    return this.caja.obtener(negocioId, id);
  }
}
