import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env';
import { AuthModule } from './modules/auth/auth.module';
import { HealthModule } from './modules/health/health.module';
import { NegociosModule } from './modules/negocios/negocios.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnv }),
    PrismaModule,
    // AuthModule registra los guards globales: toda ruta exige sesión salvo las @Publico().
    AuthModule,
    HealthModule,
    NegociosModule,
  ],
})
export class AppModule {}
