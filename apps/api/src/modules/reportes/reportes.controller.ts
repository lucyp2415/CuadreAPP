import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import {
  type DiaReporte,
  type GananciaEstimada,
  MetodoPago,
  type ProductosTop,
  type ProductosTopQuery,
  productosTopSchema,
  type ProductoTop,
  type RangoReporte,
  rangoReporteSchema,
  type ReporteVendedores,
  type ResumenReporte,
  type VentasPorDia,
  type VentasDeVendedor,
  type VentasPorMetodo,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { NegocioActual, Roles, UsuarioActual } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ReportesService } from './reportes.service';

class ConteoDto {
  @ApiProperty() cantidad: number;
  @ApiProperty({ description: 'Centavos' }) total: number;
}

class VentasPorMetodoDto implements VentasPorMetodo {
  @ApiProperty({ enum: Object.values(MetodoPago) }) metodo: MetodoPago;
  @ApiProperty() cantidad: number;
  @ApiProperty({ description: 'Centavos' }) total: number;
}

class GananciaDto implements GananciaEstimada {
  @ApiProperty({ description: 'Ventas sin ITBIS y con descuento' }) ventasSinItbis: number;
  @ApiProperty({ description: 'Costo de lo vendido (costo al momento de vender)' })
  costoVendido: number;
  @ApiProperty() gastos: number;
  @ApiProperty({ description: 'ventasSinItbis − costoVendido − gastos' }) ganancia: number;
  @ApiProperty({ description: 'Unidades vendidas sin costo conocido' }) unidadesSinCosto: number;
}

class ResumenDto implements ResumenReporte {
  @ApiProperty({ example: '2026-12-01' }) desde: string;
  @ApiProperty({ example: '2026-12-07' }) hasta: string;
  @ApiProperty({ type: ConteoDto, description: 'Solo ventas completadas' }) ventas: ConteoDto;
  @ApiProperty({ type: ConteoDto }) gastos: ConteoDto;
  @ApiProperty({ description: 'Ventas − gastos, en centavos' }) balance: number;
  @ApiProperty({ type: [VentasPorMetodoDto] }) ventasPorMetodo: VentasPorMetodoDto[];
  @ApiProperty({ type: ConteoDto }) anuladas: ConteoDto;
  @ApiProperty({ type: GananciaDto, nullable: true, description: 'null para el cajero' })
  ganancia: GananciaDto | null;
}

class ProductoTopDto implements ProductoTop {
  @ApiProperty() productoId: string;
  @ApiProperty() nombre: string;
  @ApiProperty() cantidad: number;
  @ApiProperty({ description: 'Centavos, a precio de lista' }) total: number;
}

class ProductosTopDto implements ProductosTop {
  @ApiProperty({ type: [ProductoTopDto] }) productos: ProductoTopDto[];
}

class DiaDto implements DiaReporte {
  @ApiProperty({ example: '2026-12-05' }) dia: string;
  @ApiProperty({ description: 'Centavos' }) ventas: number;
  @ApiProperty() cantidadVentas: number;
  @ApiProperty({ description: 'Centavos' }) gastos: number;
}

class VentasPorDiaDto implements VentasPorDia {
  @ApiProperty({ type: [DiaDto] }) dias: DiaDto[];
}

class VentasDeVendedorDto implements VentasDeVendedor {
  @ApiProperty({ type: String, nullable: true, description: 'null: ventas sin vendedor' })
  vendedorId: string | null;
  @ApiProperty({ example: 'María Gómez' }) nombre: string;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Porcentaje del rango alcanzado, en centésimas (null sin rangos)',
  })
  comisionPct: number | null;
  @ApiProperty() activo: boolean;
  @ApiProperty() cantidadVentas: number;
  @ApiProperty({ description: 'Centavos' }) totalVendido: number;
  @ApiProperty({ description: 'Centavos, con el porcentaje de cada venta' }) comision: number;
}

class TotalesVendedoresDto {
  @ApiProperty() cantidadVentas: number;
  @ApiProperty({ description: 'Centavos' }) totalVendido: number;
  @ApiProperty({ description: 'Centavos' }) comision: number;
}

class RangoComisionReporteDto {
  @ApiProperty({ description: 'Centavos', example: 0 }) desde: number;
  @ApiProperty({ description: 'Centésimas de punto', example: 300 }) comisionPct: number;
}

class ReporteVendedoresDto implements ReporteVendedores {
  @ApiProperty({ example: '2026-12-01' }) desde: string;
  @ApiProperty({ example: '2026-12-31' }) hasta: string;
  @ApiProperty({
    enum: ['RANGOS', 'SIN_RANGOS'],
    description:
      'RANGOS: % del rango alcanzado en el período sobre todo lo vendido. SIN_RANGOS: comisión 0.',
  })
  modo: 'RANGOS' | 'SIN_RANGOS';
  @ApiProperty({ type: [RangoComisionReporteDto] }) rangos: RangoComisionReporteDto[];
  @ApiProperty({ type: [VentasDeVendedorDto] }) vendedores: VentasDeVendedorDto[];
  @ApiProperty({ type: TotalesVendedoresDto }) totales: TotalesVendedoresDto;
}

@ApiTags('Reportes')
@ApiBearerAuth()
@Controller('reportes')
export class ReportesController {
  constructor(private readonly reportes: ReportesService) {}

  @Get('resumen')
  @ApiOperation({
    summary: 'Ventas, gastos, balance y ganancia estimada de un rango de días (Santo Domingo)',
    description: 'La ganancia solo la ve el dueño (null para el cajero).',
  })
  @ApiOkResponse({ type: ResumenDto })
  resumen(
    @UsuarioActual() actual: UsuarioToken,
    @Query(new ZodValidationPipe(rangoReporteSchema)) query: RangoReporte,
  ): Promise<ResumenReporte> {
    return this.reportes.resumen(actual, query);
  }

  @Get('productos-top')
  @ApiOperation({ summary: 'Productos más vendidos (por unidades) en el rango' })
  @ApiOkResponse({ type: ProductosTopDto })
  productosTop(
    @NegocioActual() negocioId: string,
    @Query(new ZodValidationPipe(productosTopSchema)) query: ProductosTopQuery,
  ): Promise<ProductosTop> {
    return this.reportes.productosTop(negocioId, query);
  }

  @Get('ventas-por-dia')
  @ApiOperation({ summary: 'Ventas y gastos de cada día del rango, con los días en cero' })
  @ApiOkResponse({ type: VentasPorDiaDto })
  ventasPorDia(
    @NegocioActual() negocioId: string,
    @Query(new ZodValidationPipe(rangoReporteSchema)) query: RangoReporte,
  ): Promise<VentasPorDia> {
    return this.reportes.ventasPorDia(negocioId, query);
  }

  @Get('vendedores')
  @Roles('DUENO')
  @ApiOperation({
    summary: 'Ventas y comisión de cada vendedor en el rango (solo el dueño)',
    description: 'Solo ventas completadas. La comisión usa el porcentaje que había al vender.',
  })
  @ApiOkResponse({ type: ReporteVendedoresDto })
  vendedores(
    @NegocioActual() negocioId: string,
    @Query(new ZodValidationPipe(rangoReporteSchema)) query: RangoReporte,
  ): Promise<ReporteVendedores> {
    return this.reportes.vendedores(negocioId, query);
  }
}
