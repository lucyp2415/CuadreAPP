import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import {
  type Login,
  loginSchema,
  type Registro,
  registroSchema,
  type SesionRespuesta,
  type Yo,
} from '@cuadre/shared';
import type { CookieOptions, Request, Response } from 'express';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { Publico, UsuarioActual } from '../../common/decorators/auth.decorators';
import { OrigenPermitidoGuard } from '../../common/guards/origen-permitido.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApiZodBody } from '../../common/swagger/zod-openapi';
import type { Env } from '../../config/env';
import { SesionRespuestaDto, YoDto } from './auth.dto';
import { AuthService, type SesionEmitida } from './auth.service';
import {
  DemasiadosIntentosException,
  LIMITE_POR_CORREO,
  LIMITE_POR_IP,
} from './limite-intentos.service';
import {
  borrarCookieRefresh,
  COOKIE_REFRESH,
  leerCookieRefresh,
  opcionesCookie,
  ponerCookieRefresh,
} from './refresh-cookie';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  private readonly cookie: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService<Env, true>,
  ) {
    this.cookie = opcionesCookie({
      NODE_ENV: config.get('NODE_ENV', { infer: true }),
      COOKIE_SAMESITE: config.get('COOKIE_SAMESITE', { infer: true }),
    });
  }

  @Publico()
  @Post('registro')
  @ApiOperation({ summary: 'Crear un negocio con su usuario dueño y abrir sesión' })
  @ApiZodBody(registroSchema)
  @ApiCreatedResponse({ type: SesionRespuestaDto })
  async registro(
    @Body(new ZodValidationPipe(registroSchema)) datos: Registro,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SesionRespuesta> {
    return this.responder(res, await this.auth.registro(datos));
  }

  @Publico()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Entrar con correo y contraseña' })
  @ApiZodBody(loginSchema)
  @ApiOkResponse({ type: SesionRespuestaDto })
  @ApiTooManyRequestsResponse({
    description: `Más de ${String(LIMITE_POR_CORREO.max)} fallos con un correo (o ${String(LIMITE_POR_IP.max)} desde una IP) en 15 minutos. Trae \`Retry-After\`.`,
  })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) datos: Login,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SesionRespuesta> {
    try {
      return this.responder(res, await this.auth.login(datos, req.ip));
    } catch (error) {
      if (error instanceof DemasiadosIntentosException) {
        res.setHeader('Retry-After', String(error.segundos));
      }
      throw error;
    }
  }

  @Publico()
  @UseGuards(OrigenPermitidoGuard)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Renovar el access token',
    description: `Usa y rota el refresh token de la cookie httpOnly \`${COOKIE_REFRESH}\`.`,
  })
  @ApiCookieAuth(COOKIE_REFRESH)
  @ApiOkResponse({ type: SesionRespuestaDto })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SesionRespuesta> {
    try {
      return this.responder(res, await this.auth.refrescar(leerCookieRefresh(req)));
    } catch (error) {
      borrarCookieRefresh(res, this.cookie);
      throw error;
    }
  }

  @Publico()
  @UseGuards(OrigenPermitidoGuard)
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cerrar la sesión de este dispositivo' })
  @ApiCookieAuth(COOKIE_REFRESH)
  @ApiNoContentResponse()
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(leerCookieRefresh(req));
    borrarCookieRefresh(res, this.cookie);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Usuario y negocio de la sesión actual' })
  @ApiOkResponse({ type: YoDto })
  me(@UsuarioActual() usuario: UsuarioToken): Promise<Yo> {
    return this.auth.yo(usuario);
  }

  private responder(res: Response, { sesion, refresh }: SesionEmitida): SesionRespuesta {
    ponerCookieRefresh(res, refresh, this.cookie);
    return sesion;
  }
}
