import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import type { HealthStatus } from './health.dto';

/** Tiempo máximo para que la BD responda en el healthcheck. */
const TIMEOUT_BD_MS = 3000;

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  async check(): Promise<HealthStatus> {
    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) => {
          setTimeout(() => {
            reject(new Error('timeout'));
          }, TIMEOUT_BD_MS).unref();
        }),
      ]);
    } catch {
      throw new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'BASE_DE_DATOS_NO_DISPONIBLE',
        'La base de datos no responde.',
      );
    }
    return { estado: 'ok', baseDeDatos: 'ok', hora: new Date().toISOString() };
  }
}
