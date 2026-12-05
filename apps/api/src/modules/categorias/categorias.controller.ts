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
import { type CategoriaDatos, type CategoriaEntrada, categoriaSchema } from '@cuadre/shared';
import { NegocioActual, Roles } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApiZodBody } from '../../common/swagger/zod-openapi';
import { CategoriasService } from './categorias.service';

export class CategoriaDto implements CategoriaDatos {
  @ApiProperty({ example: 'clx0categoria00000000000' })
  id: string;

  @ApiProperty({ example: 'Bebidas' })
  nombre: string;

  @ApiProperty({ description: 'Productos activos en la categoría', example: 12 })
  productos: number;
}

@ApiTags('Categorías')
@ApiBearerAuth()
@Controller('categorias')
export class CategoriasController {
  constructor(private readonly categorias: CategoriasService) {}

  @Get()
  @ApiOperation({ summary: 'Categorías del negocio, por nombre' })
  @ApiOkResponse({ type: [CategoriaDto] })
  listar(@NegocioActual() negocioId: string): Promise<CategoriaDatos[]> {
    return this.categorias.listar(negocioId);
  }

  @Post()
  @Roles('DUENO')
  @ApiOperation({ summary: 'Crear una categoría (solo el dueño)' })
  @ApiZodBody(categoriaSchema)
  @ApiCreatedResponse({ type: CategoriaDto })
  crear(
    @NegocioActual() negocioId: string,
    @Body(new ZodValidationPipe(categoriaSchema)) datos: CategoriaEntrada,
  ): Promise<CategoriaDatos> {
    return this.categorias.crear(negocioId, datos);
  }

  @Patch(':id')
  @Roles('DUENO')
  @ApiOperation({ summary: 'Cambiar el nombre de una categoría (solo el dueño)' })
  @ApiZodBody(categoriaSchema)
  @ApiOkResponse({ type: CategoriaDto })
  renombrar(
    @NegocioActual() negocioId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(categoriaSchema)) datos: CategoriaEntrada,
  ): Promise<CategoriaDatos> {
    return this.categorias.renombrar(negocioId, id, datos);
  }

  @Delete(':id')
  @Roles('DUENO')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Borrar una categoría (solo el dueño)',
    description: 'Sus productos no se borran: quedan sin categoría.',
  })
  @ApiNoContentResponse()
  eliminar(@NegocioActual() negocioId: string, @Param('id') id: string): Promise<void> {
    return this.categorias.eliminar(negocioId, id);
  }
}
