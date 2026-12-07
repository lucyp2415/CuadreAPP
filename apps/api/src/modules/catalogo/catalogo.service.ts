import { randomBytes } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type CatalogoDatos,
  type CategoriaCatalogo,
  calcItbis,
  type EnlaceCatalogo,
  type TasaItbis,
} from '@cuadre/shared';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';

/** Forma del token del enlace público: 24 bytes al azar en base64url (32 caracteres). */
export const TOKEN_CATALOGO = /^[A-Za-z0-9_-]{32}$/;

const catalogoNoEncontrado = () =>
  new AppException(
    HttpStatus.NOT_FOUND,
    'CATALOGO_NO_ENCONTRADO',
    'Este catálogo no existe o el negocio ya no lo comparte.',
  );

@Injectable()
export class CatalogoService {
  constructor(private readonly prisma: PrismaService) {}

  /** Catálogo del negocio con sesión. */
  catalogo(negocioId: string): Promise<CatalogoDatos> {
    return this.armar(negocioId);
  }

  /** Catálogo por el enlace público. Si el enlace está apagado o no existe: 404. */
  async publico(token: string): Promise<CatalogoDatos> {
    if (!TOKEN_CATALOGO.test(token)) throw catalogoNoEncontrado();
    const negocio = await this.prisma.negocio.findUnique({
      where: { catalogoToken: token },
      select: { id: true },
    });
    if (!negocio) throw catalogoNoEncontrado();
    return this.armar(negocio.id);
  }

  async enlace(negocioId: string): Promise<EnlaceCatalogo> {
    const negocio = await this.prisma.negocio.findUniqueOrThrow({
      where: { id: negocioId },
      select: { catalogoToken: true },
    });
    return { token: negocio.catalogoToken };
  }

  /** Crea un enlace nuevo. El anterior, si había, deja de funcionar. */
  async crearEnlace(negocioId: string): Promise<EnlaceCatalogo> {
    const token = randomBytes(24).toString('base64url');
    await this.prisma.negocio.update({
      where: { id: negocioId },
      data: { catalogoToken: token },
    });
    return { token };
  }

  async apagarEnlace(negocioId: string): Promise<void> {
    await this.prisma.negocio.update({
      where: { id: negocioId },
      data: { catalogoToken: null },
    });
  }

  private async armar(negocioId: string): Promise<CatalogoDatos> {
    const [negocio, productos] = await this.prisma.$transaction([
      this.prisma.negocio.findUniqueOrThrow({
        where: { id: negocioId },
        select: { nombre: true, telefono: true, direccion: true, preciosIncluyenItbis: true },
      }),
      this.prisma.producto.findMany({
        where: { negocioId, activo: true },
        select: {
          id: true,
          nombre: true,
          precio: true,
          itbis: true,
          imagenUrl: true,
          categoria: { select: { id: true, nombre: true } },
        },
      }),
    ]);

    const grupos = new Map<string | null, CategoriaCatalogo>();
    for (const p of productos) {
      const clave = p.categoria?.id ?? null;
      let grupo = grupos.get(clave);
      if (!grupo) {
        grupo = { id: clave, nombre: p.categoria?.nombre ?? 'Otros', productos: [] };
        grupos.set(clave, grupo);
      }
      const tasa: TasaItbis = p.itbis === 18 ? 18 : 0;
      grupo.productos.push({
        id: p.id,
        nombre: p.nombre,
        // El cliente ve lo que va a pagar.
        precio: calcItbis(p.precio, tasa, negocio.preciosIncluyenItbis).total,
        imagenUrl: p.imagenUrl,
      });
    }

    // Orden de diccionario en español (la base de datos pone "Ámbar" después de "Zafiro").
    const orden = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
    const categorias = [...grupos.values()].sort((a, b) => {
      if (a.id === null) return 1;
      if (b.id === null) return -1;
      return orden.compare(a.nombre, b.nombre);
    });
    for (const categoria of categorias) {
      categoria.productos.sort((a, b) => orden.compare(a.nombre, b.nombre));
    }
    return {
      negocio: { nombre: negocio.nombre, telefono: negocio.telefono, direccion: negocio.direccion },
      categorias,
    };
  }
}
