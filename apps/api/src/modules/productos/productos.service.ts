import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type ActualizarProducto,
  type AjusteStock,
  type AjusteStockRespuesta,
  type CrearProducto,
  type ListarProductos,
  type Pagina,
  PRODUCTOS_POR_PAGINA,
  type ProductoDatos,
  type TasaItbis,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { AppException } from '../../common/errors/app.exception';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CategoriasService } from '../categorias/categorias.service';
import { FotosService } from '../fotos/fotos.service';

const PRODUCTO_SELECT = {
  id: true,
  nombre: true,
  codigo: true,
  precio: true,
  costo: true,
  itbis: true,
  existencias: true,
  imagenUrl: true,
  activo: true,
  categoria: { select: { id: true, nombre: true } },
} as const;

type ProductoFila = Prisma.ProductoGetPayload<{ select: typeof PRODUCTO_SELECT }>;

/** El cajero no ve el costo: con precio y costo se saca la ganancia (sección 3, roles). */
function aDatos(p: ProductoFila, actual: UsuarioToken): ProductoDatos {
  return {
    ...p,
    itbis: (p.itbis === 18 ? 18 : 0) satisfies TasaItbis,
    costo: actual.rol === 'DUENO' ? p.costo : null,
  };
}

const productoNoEncontrado = () =>
  new AppException(
    HttpStatus.NOT_FOUND,
    'PRODUCTO_NO_ENCONTRADO',
    'No encontramos ese producto en tu negocio.',
  );

@Injectable()
export class ProductosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly categorias: CategoriasService,
    private readonly fotos: FotosService,
  ) {}

  /**
   * Productos por nombre: los activos o, con `desactivados`, solo los desactivados (eso solo
   * lo puede pedir el dueño). `buscar` mira el nombre y el código.
   */
  async listar(actual: UsuarioToken, query: ListarProductos): Promise<Pagina<ProductoDatos>> {
    const { buscar, categoriaId, agotados, desactivados, page } = query;
    if (desactivados === true && actual.rol !== 'DUENO') {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        'SIN_PERMISO',
        'Solo el dueño del negocio puede hacer esto.',
      );
    }
    const where: Prisma.ProductoWhereInput = {
      negocioId: actual.negocioId,
      activo: desactivados !== true,
      ...(categoriaId ? { categoriaId } : {}),
      ...(agotados === true ? { existencias: { lte: 0 } } : {}),
      ...(buscar
        ? {
            OR: [
              { nombre: { contains: buscar, mode: 'insensitive' } },
              { codigo: { contains: buscar, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, filas] = await this.prisma.$transaction([
      this.prisma.producto.count({ where }),
      this.prisma.producto.findMany({
        where,
        select: PRODUCTO_SELECT,
        orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * PRODUCTOS_POR_PAGINA,
        take: PRODUCTOS_POR_PAGINA,
      }),
    ]);
    return {
      items: filas.map((p) => aDatos(p, actual)),
      total,
      pagina: page,
      porPagina: PRODUCTOS_POR_PAGINA,
    };
  }

  async obtener(actual: UsuarioToken, id: string): Promise<ProductoDatos> {
    const producto = await this.prisma.producto.findFirst({
      where: { id, negocioId: actual.negocioId },
      select: PRODUCTO_SELECT,
    });
    if (!producto) throw productoNoEncontrado();
    return aDatos(producto, actual);
  }

  async crear(actual: UsuarioToken, datos: CrearProducto): Promise<ProductoDatos> {
    const { negocioId } = actual;
    if (datos.categoriaId) await this.categorias.exigirExiste(negocioId, datos.categoriaId);
    if (datos.codigo) await this.exigirCodigoLibre(negocioId, datos.codigo);

    const producto = await this.prisma.producto.create({
      data: { ...datos, negocioId },
      select: PRODUCTO_SELECT,
    });
    return aDatos(producto, actual);
  }

  async actualizar(
    actual: UsuarioToken,
    id: string,
    datos: ActualizarProducto,
  ): Promise<ProductoDatos> {
    const { negocioId } = actual;
    const actualEnBd = await this.prisma.producto.findFirst({
      where: { id, negocioId },
      select: { codigo: true },
    });
    if (!actualEnBd) throw productoNoEncontrado();
    if (datos.categoriaId) await this.categorias.exigirExiste(negocioId, datos.categoriaId);
    // Al reactivar, su código viejo puede haberlo tomado otro producto mientras estaba inactivo.
    const codigo =
      datos.codigo !== undefined ? datos.codigo : datos.activo ? actualEnBd.codigo : null;
    if (codigo) await this.exigirCodigoLibre(negocioId, codigo, id);

    const producto = await this.prisma.producto.update({
      where: { id, negocioId },
      data: datos,
      select: PRODUCTO_SELECT,
    });
    return aDatos(producto, actual);
  }

  /** `DELETE` no borra: desactiva, porque las ventas viejas lo siguen nombrando. */
  async desactivar(actual: UsuarioToken, id: string): Promise<void> {
    const { count } = await this.prisma.producto.updateMany({
      where: { id, negocioId: actual.negocioId },
      data: { activo: false },
    });
    if (count === 0) throw productoNoEncontrado();
  }

  /** Pone o cambia la foto del producto. La foto vieja se borra del disco. */
  async ponerFoto(actual: UsuarioToken, id: string, datos: Buffer): Promise<ProductoDatos> {
    const previo = await this.prisma.producto.findFirst({
      where: { id, negocioId: actual.negocioId },
      select: { imagenUrl: true },
    });
    if (!previo) throw productoNoEncontrado();
    const imagenUrl = await this.fotos.guardar(datos);
    const producto = await this.prisma.producto.update({
      where: { id, negocioId: actual.negocioId },
      data: { imagenUrl },
      select: PRODUCTO_SELECT,
    });
    await this.fotos.borrar(previo.imagenUrl);
    return aDatos(producto, actual);
  }

  async quitarFoto(actual: UsuarioToken, id: string): Promise<ProductoDatos> {
    const previo = await this.prisma.producto.findFirst({
      where: { id, negocioId: actual.negocioId },
      select: { imagenUrl: true },
    });
    if (!previo) throw productoNoEncontrado();
    const producto = await this.prisma.producto.update({
      where: { id, negocioId: actual.negocioId },
      data: { imagenUrl: null },
      select: PRODUCTO_SELECT,
    });
    await this.fotos.borrar(previo.imagenUrl);
    return aDatos(producto, actual);
  }

  /**
   * Ajusta las existencias en una transacción y lo deja en la auditoría.
   * Entrada y salida usan incremento atómico, así no se pisan con una venta simultánea.
   */
  async ajustarStock(
    actual: UsuarioToken,
    id: string,
    ajuste: AjusteStock,
  ): Promise<AjusteStockRespuesta> {
    const { negocioId, usuarioId } = actual;
    const { tipo, cantidad, motivo } = ajuste;

    return this.prisma.$transaction(async (tx) => {
      const previo = await tx.producto.findFirst({
        where: { id, negocioId },
        select: { existencias: true, nombre: true },
      });
      if (!previo) throw productoNoEncontrado();

      let producto: ProductoFila;
      let antes: number;
      if (tipo === 'CONTEO') {
        producto = await tx.producto.update({
          where: { id, negocioId },
          data: { existencias: cantidad },
          select: PRODUCTO_SELECT,
        });
        antes = previo.existencias;
      } else if (tipo === 'ENTRADA') {
        producto = await tx.producto.update({
          where: { id, negocioId },
          data: { existencias: { increment: cantidad } },
          select: PRODUCTO_SELECT,
        });
        antes = producto.existencias - cantidad;
      } else {
        // Solo resta si alcanza: la condición va en el mismo UPDATE.
        const { count } = await tx.producto.updateMany({
          where: { id, negocioId, existencias: { gte: cantidad } },
          data: { existencias: { decrement: cantidad } },
        });
        if (count === 0) {
          throw new AppException(
            HttpStatus.CONFLICT,
            'EXISTENCIAS_INSUFICIENTES',
            `Solo hay ${String(Math.max(previo.existencias, 0))} de ${previo.nombre}; no puedes sacar ${String(cantidad)}.`,
          );
        }
        producto = await tx.producto.findFirstOrThrow({
          where: { id, negocioId },
          select: PRODUCTO_SELECT,
        });
        antes = producto.existencias + cantidad;
      }

      await tx.auditoria.create({
        data: {
          negocioId,
          usuarioId,
          accion: 'AJUSTE_STOCK',
          entidad: 'Producto',
          entidadId: id,
          datos: { tipo, cantidad, motivo: motivo ?? null, antes, despues: producto.existencias },
        },
      });
      return { producto: aDatos(producto, actual), antes, despues: producto.existencias };
    });
  }

  /** Dos productos activos no pueden tener el mismo código (el escáner no sabría cuál es). */
  private async exigirCodigoLibre(negocioId: string, codigo: string, salvoId?: string) {
    const otro = await this.prisma.producto.findFirst({
      where: {
        negocioId,
        activo: true,
        codigo: { equals: codigo, mode: 'insensitive' },
        ...(salvoId ? { NOT: { id: salvoId } } : {}),
      },
      select: { nombre: true },
    });
    if (otro) {
      throw new AppException(
        HttpStatus.CONFLICT,
        'CODIGO_EN_USO',
        `Ese código ya lo tiene otro producto: ${otro.nombre}.`,
      );
    }
  }
}
