import { HttpStatus, Injectable } from '@nestjs/common';
import type { CategoriaDatos, CategoriaEntrada } from '@cuadre/shared';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';

const CATEGORIA_SELECT = {
  id: true,
  nombre: true,
  _count: { select: { productos: { where: { activo: true } } } },
} as const;

function aDatos(c: { id: string; nombre: string; _count: { productos: number } }): CategoriaDatos {
  return { id: c.id, nombre: c.nombre, productos: c._count.productos };
}

export const categoriaNoEncontrada = () =>
  new AppException(
    HttpStatus.NOT_FOUND,
    'CATEGORIA_NO_ENCONTRADA',
    'Esa categoría no existe en tu negocio.',
  );

@Injectable()
export class CategoriasService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(negocioId: string): Promise<CategoriaDatos[]> {
    const categorias = await this.prisma.categoria.findMany({
      where: { negocioId },
      select: CATEGORIA_SELECT,
      orderBy: { nombre: 'asc' },
    });
    return categorias.map(aDatos);
  }

  async crear(negocioId: string, { nombre }: CategoriaEntrada): Promise<CategoriaDatos> {
    await this.exigirNombreLibre(negocioId, nombre);
    return aDatos(
      await this.prisma.categoria.create({
        data: { negocioId, nombre },
        select: CATEGORIA_SELECT,
      }),
    );
  }

  async renombrar(
    negocioId: string,
    id: string,
    { nombre }: CategoriaEntrada,
  ): Promise<CategoriaDatos> {
    await this.exigirExiste(negocioId, id);
    await this.exigirNombreLibre(negocioId, nombre, id);
    return aDatos(
      await this.prisma.categoria.update({
        where: { id, negocioId },
        data: { nombre },
        select: CATEGORIA_SELECT,
      }),
    );
  }

  /** Borra la categoría; sus productos quedan sin categoría (no se borran). */
  async eliminar(negocioId: string, id: string): Promise<void> {
    const { count } = await this.prisma.categoria.deleteMany({ where: { id, negocioId } });
    if (count === 0) throw categoriaNoEncontrada();
  }

  /** Lanza 404 si la categoría no es de este negocio. */
  async exigirExiste(negocioId: string, id: string): Promise<void> {
    const existe = await this.prisma.categoria.count({ where: { id, negocioId } });
    if (existe === 0) throw categoriaNoEncontrada();
  }

  private async exigirNombreLibre(negocioId: string, nombre: string, salvoId?: string) {
    const repetida = await this.prisma.categoria.count({
      where: {
        negocioId,
        nombre: { equals: nombre, mode: 'insensitive' },
        ...(salvoId ? { NOT: { id: salvoId } } : {}),
      },
    });
    if (repetida > 0) {
      throw new AppException(
        HttpStatus.CONFLICT,
        'CATEGORIA_EXISTE',
        'Ya tienes una categoría con ese nombre.',
      );
    }
  }
}
