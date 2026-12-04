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

  const port = app.get<ConfigService<Env, true>>(ConfigService).get('PORT', { infer: true });
  // Railway exige escuchar en process.env.PORT y en 0.0.0.0 (sección 8).
  await app.listen(port, '0.0.0.0');
  Logger.log(`API lista en http://localhost:${port}/api (docs en /api/docs)`, 'Bootstrap');
}

void bootstrap();
