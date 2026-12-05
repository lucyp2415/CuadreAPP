import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { Express } from 'express';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { origenesPermitidos } from './common/guards/origen-permitido.guard';
import type { Env } from './config/env';

/** Configuración común a `main.ts` y a los tests e2e, para que prueben la misma app. */
export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  // Railway pone un proxy delante: la IP real del cliente (para limitar intentos de login)
  // llega en X-Forwarded-For. Se confía solo en el primer salto.
  (app.getHttpAdapter().getInstance() as Express).set('trust proxy', 1);
  app.setGlobalPrefix('api');
  app.useGlobalFilters(new AllExceptionsFilter());
  app.use(cookieParser());
  app.enableCors({ origin: origenesPermitidos(config), credentials: true });
  app.enableShutdownHooks();
}

export function setupSwagger(app: INestApplication): void {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Cuadre API')
      .setDescription(
        'API de Cuadre. Todos los montos van en centavos enteros (DOP). ' +
          'Autenticación: el access token (15 min) va en `Authorization: Bearer …`; ' +
          'el refresh token viaja solo en una cookie httpOnly.',
      )
      .setVersion('0.1.0')
      .addBearerAuth()
      .build(),
  );
  SwaggerModule.setup('api/docs', app, document);
}
