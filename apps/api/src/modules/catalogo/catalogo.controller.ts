import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { CatalogoDatos, EnlaceCatalogo } from '@cuadre/shared';
import { NegocioActual, Publico, Roles } from '../../common/decorators/auth.decorators';
import { CatalogoService } from './catalogo.service';

@ApiTags('Catálogo')
@Controller('catalogo')
export class CatalogoController {
  constructor(private readonly catalogo: CatalogoService) {}

  @Get()
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Catálogo del negocio por categoría',
    description:
      'Productos activos con nombre, precio (con ITBIS si los precios no lo incluyen) y foto. ' +
      'Sin costo ni existencias.',
  })
  @ApiOkResponse({ description: '`CatalogoDatos` (ver @cuadre/shared).' })
  ver(@NegocioActual() negocioId: string): Promise<CatalogoDatos> {
    return this.catalogo.catalogo(negocioId);
  }

  @Get('publico/:token')
  @Publico()
  @ApiOperation({ summary: 'Catálogo por el enlace público (sin sesión)' })
  @ApiOkResponse({ description: '`CatalogoDatos` (ver @cuadre/shared).' })
  @ApiNotFoundResponse({ description: 'El enlace no existe o el negocio lo apagó.' })
  publico(@Param('token') token: string): Promise<CatalogoDatos> {
    return this.catalogo.publico(token);
  }

  @Get('enlace')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Enlace público del catálogo (`token: null` si está apagado)' })
  @ApiOkResponse({ description: '`EnlaceCatalogo`' })
  enlace(@NegocioActual() negocioId: string): Promise<EnlaceCatalogo> {
    return this.catalogo.enlace(negocioId);
  }

  @Post('enlace')
  @ApiBearerAuth()
  @Roles('DUENO')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Crear un enlace público nuevo (solo el dueño)',
    description: 'Si ya había uno, el anterior deja de funcionar.',
  })
  @ApiOkResponse({ description: '`EnlaceCatalogo`' })
  crearEnlace(@NegocioActual() negocioId: string): Promise<EnlaceCatalogo> {
    return this.catalogo.crearEnlace(negocioId);
  }

  @Delete('enlace')
  @ApiBearerAuth()
  @Roles('DUENO')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Apagar el enlace público (solo el dueño)' })
  @ApiNoContentResponse()
  apagarEnlace(@NegocioActual() negocioId: string): Promise<void> {
    return this.catalogo.apagarEnlace(negocioId);
  }
}
