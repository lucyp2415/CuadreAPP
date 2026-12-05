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
  type ActualizarCliente,
  actualizarClienteSchema,
  type ClienteDatos,
  type CrearCliente,
  crearClienteSchema,
  type EstadoCuenta,
  type ListarClientes,
  listarClientesSchema,
} from '@cuadre/shared';
import { NegocioActual, Roles } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApiZodBody, ApiZodQuery } from '../../common/swagger/zod-openapi';
import { ClienteDto, EstadoCuentaDto } from './clientes.dto';
import { ClientesService } from './clientes.service';

@ApiTags('Clientes')
@ApiBearerAuth()
@Controller('clientes')
export class ClientesController {
  constructor(private readonly clientes: ClientesService) {}

  @Get()
  @ApiOperation({
    summary: 'Clientes con su saldo de fiado; `deudores=true` deja solo los que deben',
  })
  @ApiZodQuery(listarClientesSchema)
  @ApiOkResponse({ type: [ClienteDto] })
  listar(
    @NegocioActual() negocioId: string,
    @Query(new ZodValidationPipe(listarClientesSchema)) query: ListarClientes,
  ): Promise<ClienteDatos[]> {
    return this.clientes.listar(negocioId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Un cliente con su saldo' })
  @ApiOkResponse({ type: ClienteDto })
  obtener(@NegocioActual() negocioId: string, @Param('id') id: string): Promise<ClienteDatos> {
    return this.clientes.obtener(negocioId, id);
  }

  @Get(':id/estado-cuenta')
  @ApiOperation({ summary: 'Fiados, abonos y saldo del cliente, del más viejo al más nuevo' })
  @ApiOkResponse({ type: EstadoCuentaDto })
  estadoCuenta(@NegocioActual() negocioId: string, @Param('id') id: string): Promise<EstadoCuenta> {
    return this.clientes.estadoCuenta(negocioId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Crear un cliente (dueño y cajero: hace falta para vender fiado)' })
  @ApiZodBody(crearClienteSchema)
  @ApiCreatedResponse({ type: ClienteDto })
  crear(
    @NegocioActual() negocioId: string,
    @Body(new ZodValidationPipe(crearClienteSchema)) datos: CrearCliente,
  ): Promise<ClienteDatos> {
    return this.clientes.crear(negocioId, datos);
  }

  @Patch(':id')
  @Roles('DUENO')
  @ApiOperation({ summary: 'Editar un cliente (solo el dueño)' })
  @ApiZodBody(actualizarClienteSchema)
  @ApiOkResponse({ type: ClienteDto })
  actualizar(
    @NegocioActual() negocioId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(actualizarClienteSchema)) datos: ActualizarCliente,
  ): Promise<ClienteDatos> {
    return this.clientes.actualizar(negocioId, id, datos);
  }

  @Delete(':id')
  @Roles('DUENO')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Borrar un cliente sin movimientos (solo el dueño)',
    description: 'Si tiene ventas o abonos responde 409 CLIENTE_CON_MOVIMIENTOS.',
  })
  @ApiNoContentResponse()
  eliminar(@NegocioActual() negocioId: string, @Param('id') id: string): Promise<void> {
    return this.clientes.eliminar(negocioId, id);
  }
}
