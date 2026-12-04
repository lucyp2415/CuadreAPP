import { HttpStatus, Injectable } from '@nestjs/common';
import type { ActualizarNegocio, NegocioDatos } from '@cuadre/shared';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { NEGOCIO_SELECT } from './negocio.select';

@Injectable()
export class NegociosService {
  constructor(private readonly prisma: PrismaService) {}

  /** Datos del negocio del usuario. `negocioId` siempre sale de la sesión (`@NegocioActual()`). */
  async obtener(negocioId: string): Promise<NegocioDatos> {
    const negocio = await this.prisma.negocio.findUnique({
      where: { id: negocioId },
      select: NEGOCIO_SELECT,
    });
    if (!negocio) throw this.noEncontrado();
    return negocio;
  }

  async actualizar(negocioId: string, datos: ActualizarNegocio): Promise<NegocioDatos> {
    const existe = await this.prisma.negocio.count({ where: { id: negocioId } });
    if (existe === 0) throw this.noEncontrado();
    return this.prisma.negocio.update({
      where: { id: negocioId },
      data: datos,
      select: NEGOCIO_SELECT,
    });
  }

  private noEncontrado(): AppException {
    return new AppException(
      HttpStatus.NOT_FOUND,
      'NEGOCIO_NO_ENCONTRADO',
      'No encontramos tu negocio. Entra de nuevo.',
    );
  }
}
