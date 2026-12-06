import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import {
  type ActualizarGasto,
  actualizarGastoSchema,
  type CrearGasto,
  crearGastoSchema,
  type GastoDatos,
  type ListaGastos,
  type ListarGastos,
  listarGastosSchema,
  METODOS_DINERO,
  type MetodoDinero,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { NegocioActual, Roles, UsuarioActual } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApiZodBody } from '../../common/swagger/zod-openapi';
import { GastosService } from './gastos.service';

class RefDto {
  @ApiProperty() id: string;
  @ApiProperty({ example: 'Rosa Peña' }) nombre: string;
}

class GastoDto implements GastoDatos {
  @ApiProperty() id: string;
  @ApiProperty({ example: 'Hielo' }) concepto: string;
  @ApiProperty({ type: String, nullable: true, example: 'Mercancía' }) categoria: string | null;
  @ApiProperty({ description: 'Centavos', example: 15000 }) monto: number;
  @ApiProperty({ enum: METODOS_DINERO }) metodoPago: MetodoDinero;
  @ApiProperty({ format: 'date-time' }) creadoEn: string;
  @ApiProperty({ type: RefDto }) usuario: RefDto;
}

class ResumenGastosDto {
  @ApiProperty() cantidad: number;
  @ApiProperty({ description: 'Centavos' }) total: number;
}

class ListaGastosDto implements ListaGastos {
  @ApiProperty({ type: [GastoDto] }) gastos: GastoDto[];
  @ApiProperty({ type: ResumenGastosDto }) resumen: ResumenGastosDto;
}

@ApiTags('Gastos')
@ApiBearerAuth()
@Controller('gastos')
@Roles('DUENO') // Desde 2026-12-06 el cajero no ve ni registra gastos.
export class GastosController {
  constructor(private readonly gastos: GastosService) {}

  @Get()
  @ApiOperation({
    summary: 'Gastos de un rango de días (hora de Santo Domingo), del más reciente al más viejo',
  })
  @ApiOkResponse({ type: ListaGastosDto })
  listar(
    @NegocioActual() negocioId: string,
    @Query(new ZodValidationPipe(listarGastosSchema)) query: ListarGastos,
  ): Promise<ListaGastos> {
    return this.gastos.listar(negocioId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Un gasto' })
  @ApiOkResponse({ type: GastoDto })
  obtener(@NegocioActual() negocioId: string, @Param('id') id: string): Promise<GastoDatos> {
    return this.gastos.obtener(negocioId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Registrar un gasto (solo el dueño)' })
  @ApiZodBody(crearGastoSchema)
  @ApiCreatedResponse({ type: GastoDto })
  crear(
    @UsuarioActual() actual: UsuarioToken,
    @Body(new ZodValidationPipe(crearGastoSchema)) datos: CrearGasto,
  ): Promise<GastoDatos> {
    return this.gastos.crear(actual, datos);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Corregir un gasto (solo el dueño; queda auditado)' })
  @ApiZodBody(actualizarGastoSchema)
  @ApiOkResponse({ type: GastoDto })
  actualizar(
    @UsuarioActual() actual: UsuarioToken,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(actualizarGastoSchema)) datos: ActualizarGasto,
  ): Promise<GastoDatos> {
    return this.gastos.actualizar(actual, id, datos);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borrar un gasto (solo el dueño; queda copia en la auditoría)' })
  @ApiNoContentResponse()
  eliminar(@UsuarioActual() actual: UsuarioToken, @Param('id') id: string): Promise<void> {
    return this.gastos.eliminar(actual, id);
  }
}
