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
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { NegocioActual, Roles, UsuarioActual } from '../../common/decorators/auth.decorators';
import { AppException } from '../../common/errors/app.exception';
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
    @UsuarioActual() actual: UsuarioToken,
    @Query(new ZodValidationPipe(listarClientesSchema)) query: ListarClientes,
  ): Promise<ClienteDatos[]> {
    if (query.inactivos && actual.rol !== 'DUENO') {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        'SIN_PERMISO',
        'Solo el dueño del negocio puede hacer esto.',
      );
    }
    return this.clientes.listar(actual.negocioId, query);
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
    summary: 'Desactivar un cliente (solo el dueño)',
    description:
      'No se borra: conserva su historial y su saldo. Se activa de nuevo con PATCH { activo: true }.',
  })
  @ApiNoContentResponse()
  desactivar(@NegocioActual() negocioId: string, @Param('id') id: string): Promise<void> {
    return this.clientes.desactivar(negocioId, id);
  }
}
