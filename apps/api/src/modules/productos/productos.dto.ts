import { ApiProperty } from '@nestjs/swagger';
import {
  type AjusteStockRespuesta,
  type Pagina,
  type ProductoDatos,
  TASAS_ITBIS,
  type TasaItbis,
} from '@cuadre/shared';

/** Clases solo para documentar las respuestas en Swagger; los tipos reales vienen de `@cuadre/shared`. */
class CategoriaCortaDto {
  @ApiProperty({ example: 'clx0categoria00000000000' })
  id: string;

  @ApiProperty({ example: 'Bebidas' })
  nombre: string;
}

export class ProductoDto implements ProductoDatos {
  @ApiProperty({ example: 'clx0producto000000000000' })
  id: string;

  @ApiProperty({ example: 'Refresco Rojo 20 oz' })
  nombre: string;

  @ApiProperty({ type: String, nullable: true, example: '7460123456789' })
  codigo: string | null;

  @ApiProperty({ type: CategoriaCortaDto, nullable: true })
  categoria: CategoriaCortaDto | null;

  @ApiProperty({ description: 'Centavos', example: 5000 })
  precio: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Centavos. Siempre `null` para el cajero.',
    example: 3500,
  })
  costo: number | null;

  @ApiProperty({ enum: TASAS_ITBIS, example: 18 })
  itbis: TasaItbis;

  @ApiProperty({ example: 24 })
  existencias: number;

  @ApiProperty({ type: String, nullable: true, example: null })
  imagenUrl: string | null;

  @ApiProperty({ example: true })
  activo: boolean;
}

export class PaginaProductosDto implements Pagina<ProductoDatos> {
  @ApiProperty({ type: [ProductoDto] })
  items: ProductoDto[];

  @ApiProperty({ example: 87 })
  total: number;

  @ApiProperty({ example: 1 })
  pagina: number;

  @ApiProperty({ example: 30 })
  porPagina: number;
}

export class AjusteStockRespuestaDto implements AjusteStockRespuesta {
  @ApiProperty({ type: ProductoDto })
  producto: ProductoDto;

  @ApiProperty({ example: 4 })
  antes: number;

  @ApiProperty({ example: 28 })
  despues: number;
}
