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
  ApiTags,
} from '@nestjs/swagger';
import {
  type ActualizarProducto,
  actualizarProductoSchema,
  type AjusteStock,
  type AjusteStockRespuesta,
  ajusteStockSchema,
  type CrearProducto,
  crearProductoSchema,
  type ListarProductos,
  listarProductosSchema,
  type Pagina,
  type ProductoDatos,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { Roles, UsuarioActual } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApiZodBody, ApiZodQuery } from '../../common/swagger/zod-openapi';
import { AjusteStockRespuestaDto, PaginaProductosDto, ProductoDto } from './productos.dto';
import { ProductosService } from './productos.service';

@ApiTags('Productos')
@ApiBearerAuth()
@Controller('productos')
export class ProductosController {
  constructor(private readonly productos: ProductosService) {}

  @Get()
  @ApiOperation({
    summary: 'Buscar productos activos',
    description:
      '`buscar` mira el nombre y el código. `agotados=true` deja solo los que tienen 0 o menos. ' +
      'El cajero recibe `costo: null`.',
  })
  @ApiZodQuery(listarProductosSchema)
  @ApiOkResponse({ type: PaginaProductosDto })
  listar(
    @UsuarioActual() actual: UsuarioToken,
    @Query(new ZodValidationPipe(listarProductosSchema)) query: ListarProductos,
  ): Promise<Pagina<ProductoDatos>> {
    return this.productos.listar(actual, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Un producto (también si está desactivado)' })
  @ApiOkResponse({ type: ProductoDto })
  obtener(@UsuarioActual() actual: UsuarioToken, @Param('id') id: string): Promise<ProductoDatos> {
    return this.productos.obtener(actual, id);
  }

  @Post()
  @Roles('DUENO')
  @ApiOperation({ summary: 'Crear un producto (solo el dueño)' })
  @ApiZodBody(crearProductoSchema)
  @ApiCreatedResponse({ type: ProductoDto })
  crear(
    @UsuarioActual() actual: UsuarioToken,
    @Body(new ZodValidationPipe(crearProductoSchema)) datos: CrearProducto,
  ): Promise<ProductoDatos> {
    return this.productos.crear(actual, datos);
  }

  @Patch(':id')
  @Roles('DUENO')
  @ApiOperation({
    summary: 'Cambiar un producto (solo el dueño)',
    description: 'Solo cambia lo enviado. Las existencias se cambian con `ajuste-stock`.',
  })
  @ApiZodBody(actualizarProductoSchema)
  @ApiOkResponse({ type: ProductoDto })
  actualizar(
    @UsuarioActual() actual: UsuarioToken,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(actualizarProductoSchema)) datos: ActualizarProducto,
  ): Promise<ProductoDatos> {
    return this.productos.actualizar(actual, id, datos);
  }

  @Delete(':id')
  @Roles('DUENO')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Desactivar un producto (solo el dueño)',
    description: 'No se borra: deja de salir en la lista y en ventas nuevas.',
  })
  @ApiNoContentResponse()
  desactivar(@UsuarioActual() actual: UsuarioToken, @Param('id') id: string): Promise<void> {
    return this.productos.desactivar(actual, id);
  }

  @Post(':id/ajuste-stock')
  @Roles('DUENO')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Ajustar existencias (solo el dueño)',
    description:
      '`ENTRADA` suma, `SALIDA` resta (no deja bajar de 0) y `CONTEO` fija la cantidad. ' +
      'Queda en la auditoría con el antes y el después.',
  })
  @ApiZodBody(ajusteStockSchema)
  @ApiOkResponse({ type: AjusteStockRespuestaDto })
  ajustarStock(
    @UsuarioActual() actual: UsuarioToken,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ajusteStockSchema)) ajuste: AjusteStock,
  ): Promise<AjusteStockRespuesta> {
    return this.productos.ajustarStock(actual, id, ajuste);
  }
}
