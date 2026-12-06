import { ApiProperty } from '@nestjs/swagger';
import {
  EstadoVenta,
  type ListaVentas,
  MetodoPago,
  type PagoVenta,
  type VentaDatos,
  type VentaItemDatos,
  type VentaResumen,
} from '@cuadre/shared';

/** Clases solo para documentar las respuestas en Swagger; los tipos reales vienen de `@cuadre/shared`. */
class RefDto {
  @ApiProperty({ example: 'clx0000000000000000000000' })
  id: string;

  @ApiProperty({ example: 'Rosa Peña' })
  nombre: string;
}

class VentaItemDto implements VentaItemDatos {
  @ApiProperty() id: string;
  @ApiProperty({ type: String, nullable: true, description: '`null` en venta libre' })
  productoId: string | null;
  @ApiProperty({ example: 'Refresco Rojo 20 oz' }) nombre: string;
  @ApiProperty({ example: 2 }) cantidad: number;
  @ApiProperty({ description: 'Precio cobrado por unidad, en centavos', example: 5900 })
  precioUnit: number;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Precio normal del catálogo si se cobró otro (precio especial); si no, `null`',
  })
  precioLista: number | null;
  @ApiProperty({ description: 'ITBIS de la línea en centavos', example: 1800 }) itbis: number;
  @ApiProperty({ description: 'Importe de la línea con ITBIS, en centavos', example: 11800 })
  total: number;
}

class PagoVentaDto implements PagoVenta {
  @ApiProperty({ enum: ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'FIADO'] })
  metodo: PagoVenta['metodo'];
  @ApiProperty({ description: 'Centavos', example: 60000 }) monto: number;
}

class VentaBaseDto implements Omit<VentaDatos, 'items'> {
  @ApiProperty() id: string;
  @ApiProperty({ description: 'Correlativo por negocio (#0001)', example: 1 }) numero: number;
  @ApiProperty({ format: 'date-time' }) creadaEn: string;
  @ApiProperty({ enum: Object.values(MetodoPago) }) metodoPago: MetodoPago;
  @ApiProperty({ description: 'Centavos, sin ITBIS', example: 10000 }) subtotal: number;
  @ApiProperty({ description: 'Centavos', example: 1800 }) itbis: number;
  @ApiProperty({ description: 'Descuento sobre la base sin ITBIS, en centavos', example: 0 })
  descuento: number;
  @ApiProperty({ description: 'Porcentaje en centésimas (1050 = 10.50 %)', example: 0 })
  descuentoPct: number;
  @ApiProperty({ description: 'Centavos', example: 11800 }) total: number;
  @ApiProperty({
    type: [PagoVentaDto],
    description: 'Reparto por método; una sola parte si no es combinado (MIXTO)',
  })
  pagos: PagoVentaDto[];
  @ApiProperty({ type: Number, nullable: true, description: 'Efectivo entregado (centavos)' })
  recibido: number | null;
  @ApiProperty({ type: Number, nullable: true, description: 'Centavos' }) devuelta: number | null;
  @ApiProperty({ enum: Object.values(EstadoVenta) }) estado: EstadoVenta;
  @ApiProperty({ type: String, nullable: true }) motivoAnulacion: string | null;
  @ApiProperty({ type: RefDto }) usuario: RefDto;
  @ApiProperty({ type: RefDto, nullable: true }) cliente: RefDto | null;
  @ApiProperty({ type: RefDto, nullable: true, description: 'Quién atendió' })
  vendedor: RefDto | null;
}

export class VentaDto extends VentaBaseDto implements VentaDatos {
  @ApiProperty({ type: [VentaItemDto] }) items: VentaItemDto[];
}

class VentaResumenDto extends VentaBaseDto implements VentaResumen {
  @ApiProperty({ example: 3 }) lineas: number;
}

class ResumenDto {
  @ApiProperty({ description: 'Ventas completadas', example: 12 }) cantidad: number;
  @ApiProperty({ description: 'Total de las completadas, en centavos', example: 254000 })
  total: number;
  @ApiProperty({ example: 1 }) anuladas: number;
}

export class ListaVentasDto implements ListaVentas {
  @ApiProperty({ type: [VentaResumenDto] }) ventas: VentaResumenDto[];
  @ApiProperty({ type: ResumenDto }) resumen: ResumenDto;
}
