import { ApiProperty } from '@nestjs/swagger';
import type {
  AbonoDatos,
  AbonoRespuesta,
  ClienteDatos,
  EstadoCuenta,
  ListaDeudores,
} from '@cuadre/shared';
import { EstadoVenta, METODOS_DINERO, type MetodoDinero } from '@cuadre/shared';

/** Clases solo para documentar las respuestas en Swagger; los tipos reales vienen de `@cuadre/shared`. */
export class ClienteDto implements ClienteDatos {
  @ApiProperty() id: string;
  @ApiProperty({ example: 'Rosa Peña' }) nombre: string;
  @ApiProperty({ type: String, nullable: true, example: 'Peña' }) apellido: string | null;
  @ApiProperty({ type: String, nullable: true, example: '8095550123' }) telefono: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'rosa@correo.com' }) email: string | null;
  @ApiProperty({ type: String, nullable: true }) direccion: string | null;
  @ApiProperty({ type: String, nullable: true }) nota: string | null;
  @ApiProperty({ type: String, nullable: true, example: '03-14', description: 'MM-DD, sin año' })
  cumpleanos: string | null;
  @ApiProperty({ description: 'false = desactivado (no se le puede fiar)' }) activo: boolean;
  @ApiProperty({
    description: 'Fiados − abonos en centavos (derivado). Negativo = saldo a favor.',
    example: 25000,
  })
  saldo: number;
}

class MovimientoCuentaDto {
  @ApiProperty({ enum: ['FIADO', 'ABONO'] }) tipo: 'FIADO' | 'ABONO';
  @ApiProperty() id: string;
  @ApiProperty({ format: 'date-time' }) fecha: string;
  @ApiProperty({ required: false, description: 'Solo en FIADO' }) numero?: number;
  @ApiProperty({ description: 'Centavos' }) monto: number;
  @ApiProperty({ required: false, enum: Object.values(EstadoVenta) }) estado?: EstadoVenta;
  @ApiProperty({ required: false, enum: METODOS_DINERO }) metodoPago?: MetodoDinero;
  @ApiProperty({ required: false, description: 'Solo abonos: anulado por el dueño' })
  anulado?: boolean;
  @ApiProperty({ required: false, type: String, nullable: true }) motivoAnulacion?: string | null;
  @ApiProperty({ description: 'Saldo después del movimiento (centavos)' }) saldo: number;
}

export class EstadoCuentaDto implements EstadoCuenta {
  @ApiProperty({ type: ClienteDto }) cliente: ClienteDto;
  @ApiProperty({ description: 'Ventas fiadas no anuladas (centavos)' }) fiado: number;
  @ApiProperty({ description: 'Abonos (centavos)' }) abonado: number;
  @ApiProperty({ description: 'fiado − abonado (centavos)' }) saldo: number;
  @ApiProperty({ type: [MovimientoCuentaDto] }) movimientos: EstadoCuenta['movimientos'];
}

export class ListaDeudoresDto implements ListaDeudores {
  @ApiProperty({ type: [ClienteDto] }) deudores: ClienteDto[];
  @ApiProperty({ description: 'Suma de lo que deben (centavos)' }) total: number;
}

class AbonoDto implements AbonoDatos {
  @ApiProperty() id: string;
  @ApiProperty() clienteId: string;
  @ApiProperty({ description: 'Centavos' }) monto: number;
  @ApiProperty({ enum: METODOS_DINERO }) metodoPago: MetodoDinero;
  @ApiProperty({ format: 'date-time' }) creadoEn: string;
}

export class AbonoRespuestaDto implements AbonoRespuesta {
  @ApiProperty({ type: AbonoDto }) abono: AbonoDto;
  @ApiProperty({ description: 'Saldo que le queda al cliente (centavos)' }) saldo: number;
}
