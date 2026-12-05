import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp, setupSwagger } from './app.setup';
import type { Env } from './config/env';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  setupSwagger(app);

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const port = config.get('PORT', { infer: true });
  // Railway exige escuchar en process.env.PORT y en 0.0.0.0 (sección 8); HOST=:: suma IPv6.
  await app.listen(port, config.get('HOST', { infer: true }));
  Logger.log(`API lista en http://localhost:${port}/api (docs en /api/docs)`, 'Bootstrap');
}

void bootstrap();
