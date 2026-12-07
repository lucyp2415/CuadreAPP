import { Controller, Get, HttpStatus, Param, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Publico } from '../../common/decorators/auth.decorators';
import { FotosService } from './fotos.service';

const NO_ENCONTRADA = {
  statusCode: HttpStatus.NOT_FOUND,
  code: 'FOTO_NO_ENCONTRADA',
  message: 'No encontramos esa foto.',
};

/**
 * Las fotos son públicas: salen en el catálogo que se comparte con los clientes. El nombre es
 * al azar (128 bits), así que solo las ve quien tiene el enlace.
 */
@ApiTags('Fotos')
@Publico()
@Controller('fotos')
export class FotosController {
  constructor(private readonly fotos: FotosService) {}

  @Get(':nombre')
  @ApiOperation({ summary: 'Foto de un producto (JPEG)' })
  @ApiProduces('image/jpeg')
  @ApiOkResponse({ description: 'La foto.' })
  ver(@Param('nombre') nombre: string, @Res() res: Response): void {
    const ruta = this.fotos.ruta(nombre);
    if (!ruta) {
      res.status(HttpStatus.NOT_FOUND).json(NO_ENCONTRADA);
      return;
    }
    res.sendFile(
      ruta,
      {
        // Una foto nunca cambia: si se cambia, se guarda con otro nombre.
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
        dotfiles: 'deny',
      },
      (error) => {
        if (error && !res.headersSent) res.status(HttpStatus.NOT_FOUND).json(NO_ENCONTRADA);
      },
    );
  }
}
