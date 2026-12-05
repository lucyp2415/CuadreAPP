import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type AnularVenta,
  calcularVenta,
  type CrearVenta,
  formatRD,
  type LineaConPrecio,
  type ListarVentas,
  type ListaVentas,
  MONTO_MAXIMO,
  porcentajeACentesimas,
  rangoUtcDeDias,
  type TasaItbis,
  type VentaDatos,
  type VentaResumen,
} from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { AppException } from '../../common/errors/app.exception';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { cajaAbiertaId } from '../caja/caja-abierta';

const VENTA_SELECT = {
  id: true,
  numero: true,
  creadaEn: true,
  metodoPago: true,
  subtotal: true,
  itbis: true,
  descuento: true,
  descuentoPct: true,
  total: true,
  recibido: true,
  devuelta: true,
  estado: true,
  motivoAnulacion: true,
  usuario: { select: { id: true, nombre: true } },
  cliente: { select: { id: true, nombre: true } },
} as const;

const VENTA_DETALLE_SELECT = {
  ...VENTA_SELECT,
  items: {
    select: {
      id: true,
      productoId: true,
      nombre: true,
      cantidad: true,
      precioUnit: true,
      itbis: true,
      total: true,
    },
    orderBy: { id: 'asc' },
  },
} as const;

type VentaFila = Prisma.VentaGetPayload<{ select: typeof VENTA_DETALLE_SELECT }>;

function aDatos(v: VentaFila): VentaDatos {
  return { ...v, creadaEn: v.creadaEn.toISOString() };
}

const ventaNoEncontrada = () =>
  new AppException(HttpStatus.NOT_FOUND, 'VENTA_NO_ENCONTRADA', 'No encontramos esa venta.');

type Tx = Prisma.TransactionClient;

@Injectable()
export class VentasService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Registra una venta en una sola transacción: bloquea el negocio (numeración correlativa sin
   * choques), toma precios e ITBIS de la BD, descuenta existencias, calcula los totales y la
   * guarda. Exige la caja abierta (409 `CAJA_CERRADA`). Si algo falla, no queda nada a medias.
   */
  async crear(actual: UsuarioToken, datos: CrearVenta): Promise<VentaDatos> {
    const { negocioId, usuarioId } = actual;

    const venta = await this.prisma.$transaction(async (tx) => {
      // Un solo registro de venta a la vez por negocio: así el número y el stock no se pisan.
      const [negocio] = await tx.$queryRaw<
        { preciosIncluyenItbis: boolean; permitirVentaSinStock: boolean }[]
      >`SELECT "preciosIncluyenItbis", "permitirVentaSinStock" FROM "Negocio" WHERE id = ${negocioId} FOR UPDATE`;
      if (!negocio) {
        throw new AppException(
          HttpStatus.NOT_FOUND,
          'NEGOCIO_NO_ENCONTRADO',
          'No encontramos tu negocio. Entra de nuevo.',
        );
      }
      // Solo se vende con la caja abierta: toda venta queda dentro de un cuadre.
      const cajaId = await cajaAbiertaId(tx, negocioId);
      if (!cajaId) {
        throw new AppException(
          HttpStatus.CONFLICT,
          'CAJA_CERRADA',
          'La caja está cerrada. Ábrela para poder vender.',
        );
      }

      const lineas = await this.prepararLineas(tx, negocioId, datos, negocio.permitirVentaSinStock);
      const descuentoPct = porcentajeACentesimas(datos.descuentoPorcentaje ?? 0);
      const totales = calcularVenta(lineas, negocio.preciosIncluyenItbis, descuentoPct);
      if (totales.total > MONTO_MAXIMO) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          'VENTA_DEMASIADO_GRANDE',
          'Esa venta es demasiado grande. Divídela en varias.',
        );
      }

      const pago = this.calcularPago(datos, totales.total);
      const clienteId = await this.validarCliente(tx, negocioId, datos.clienteId);

      const ultima = await tx.venta.aggregate({ where: { negocioId }, _max: { numero: true } });

      return tx.venta.create({
        data: {
          negocioId,
          usuarioId,
          clienteId,
          sesionCajaId: cajaId,
          numero: (ultima._max.numero ?? 0) + 1,
          metodoPago: datos.metodoPago,
          subtotal: totales.subtotal,
          descuento: totales.descuento,
          descuentoPct,
          itbis: totales.itbis,
          total: totales.total,
          ...pago,
          items: {
            create: totales.lineas.map((l, i) => ({
              productoId: lineas[i]?.productoId ?? null,
              nombre: l.nombre,
              cantidad: l.cantidad,
              precioUnit: l.precioUnit,
              itbis: l.itbis,
              total: l.total,
              costoUnit: lineas[i]?.costoUnit ?? null,
            })),
          },
        },
        select: VENTA_DETALLE_SELECT,
      });
    });
    return aDatos(venta);
  }

  async listar(actual: UsuarioToken, query: ListarVentas): Promise<ListaVentas> {
    const { inicio, fin } = rangoUtcDeDias(query.desde, query.hasta);
    const where: Prisma.VentaWhereInput = {
      negocioId: actual.negocioId,
      creadaEn: { gte: inicio, lt: fin },
      ...(query.metodo ? { metodoPago: query.metodo } : {}),
    };
    const [filas, completadas, anuladas] = await this.prisma.$transaction([
      this.prisma.venta.findMany({
        where,
        select: { ...VENTA_SELECT, _count: { select: { items: true } } },
        orderBy: { creadaEn: 'desc' },
      }),
      this.prisma.venta.aggregate({
        where: { ...where, estado: 'COMPLETADA' },
        _count: true,
        _sum: { total: true },
      }),
      this.prisma.venta.count({ where: { ...where, estado: 'ANULADA' } }),
    ]);
    const ventas: VentaResumen[] = filas.map(({ _count, ...v }) => ({
      ...v,
      creadaEn: v.creadaEn.toISOString(),
      lineas: _count.items,
    }));
    return {
      ventas,
      resumen: { cantidad: completadas._count, total: completadas._sum.total ?? 0, anuladas },
    };
  }

  async obtener(actual: UsuarioToken, id: string): Promise<VentaDatos> {
    const venta = await this.prisma.venta.findFirst({
      where: { id, negocioId: actual.negocioId },
      select: VENTA_DETALLE_SELECT,
    });
    if (!venta) throw ventaNoEncontrada();
    return aDatos(venta);
  }

  /**
   * Anula una venta (no se borra): la marca ANULADA con su motivo, devuelve las existencias y
   * lo deja en la auditoría. El fiado se revierte solo, porque el saldo se calcula con las
   * ventas no anuladas.
   */
  async anular(actual: UsuarioToken, id: string, { motivo }: AnularVenta): Promise<VentaDatos> {
    const { negocioId, usuarioId } = actual;
    const venta = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.venta.updateMany({
        where: { id, negocioId, estado: 'COMPLETADA' },
        data: { estado: 'ANULADA', motivoAnulacion: motivo },
      });
      if (count === 0) {
        const existe = await tx.venta.count({ where: { id, negocioId } });
        if (existe === 0) throw ventaNoEncontrada();
        throw new AppException(
          HttpStatus.CONFLICT,
          'VENTA_YA_ANULADA',
          'Esta venta ya estaba anulada.',
        );
      }

      const anulada = await tx.venta.findFirstOrThrow({
        where: { id, negocioId },
        select: VENTA_DETALLE_SELECT,
      });
      for (const item of anulada.items) {
        if (!item.productoId) continue;
        // updateMany con negocioId: nunca toca un producto de otro negocio.
        await tx.producto.updateMany({
          where: { id: item.productoId, negocioId },
          data: { existencias: { increment: item.cantidad } },
        });
      }
      await tx.auditoria.create({
        data: {
          negocioId,
          usuarioId,
          accion: 'ANULAR_VENTA',
          entidad: 'Venta',
          entidadId: id,
          datos: {
            numero: anulada.numero,
            total: anulada.total,
            metodoPago: anulada.metodoPago,
            motivo,
          },
        },
      });
      return anulada;
    });
    return aDatos(venta);
  }

  /**
   * Convierte las líneas pedidas en líneas con precio: los productos salen de la BD (precio,
   * ITBIS y nombre actuales) y se descuentan sus existencias.
   */
  private async prepararLineas(
    tx: Tx,
    negocioId: string,
    datos: CrearVenta,
    permitirSinStock: boolean,
  ): Promise<(LineaConPrecio & { productoId: string | null; costoUnit: number | null })[]> {
    const porProducto = new Map<string, number>();
    for (const item of datos.items) {
      if ('productoId' in item) {
        porProducto.set(item.productoId, (porProducto.get(item.productoId) ?? 0) + item.cantidad);
      }
    }

    const productos = await tx.producto.findMany({
      where: { id: { in: [...porProducto.keys()] }, negocioId, activo: true },
      select: { id: true, nombre: true, precio: true, costo: true, itbis: true, existencias: true },
    });
    const porId = new Map(productos.map((p) => [p.id, p]));
    if (porId.size !== porProducto.size) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'PRODUCTO_NO_ENCONTRADO',
        'Uno de los productos ya no está disponible. Revisa el carrito.',
      );
    }

    for (const [productoId, cantidad] of porProducto) {
      const producto = porId.get(productoId);
      if (!producto) continue;
      if (permitirSinStock) {
        await tx.producto.update({
          where: { id: productoId, negocioId },
          data: { existencias: { decrement: cantidad } },
        });
        continue;
      }
      // Sin permiso para vender sin existencias: solo descuenta si alcanza (en el mismo UPDATE).
      const { count } = await tx.producto.updateMany({
        where: { id: productoId, negocioId, existencias: { gte: cantidad } },
        data: { existencias: { decrement: cantidad } },
      });
      if (count === 0) {
        throw new AppException(
          HttpStatus.CONFLICT,
          'SIN_EXISTENCIAS',
          `No hay suficiente ${producto.nombre}: quedan ${String(Math.max(producto.existencias, 0))}.`,
        );
      }
    }

    return datos.items.map((item) => {
      if ('productoId' in item) {
        const p = porId.get(item.productoId);
        if (!p) throw new Error('Producto validado que desapareció');
        const tasa: TasaItbis = p.itbis === 18 ? 18 : 0;
        return {
          productoId: p.id,
          nombre: p.nombre,
          cantidad: item.cantidad,
          precioUnit: p.precio,
          costoUnit: p.costo,
          tasa,
        };
      }
      return {
        productoId: null,
        nombre: item.nombre,
        cantidad: item.cantidad,
        precioUnit: item.precioUnit,
        costoUnit: null,
        tasa: item.itbis,
      };
    });
  }

  /** Efectivo: lo recibido no puede ser menor que el total. Otros métodos no llevan devuelta. */
  private calcularPago(
    datos: CrearVenta,
    total: number,
  ): { recibido: number | null; devuelta: number | null } {
    if (datos.metodoPago !== 'EFECTIVO') return { recibido: null, devuelta: null };
    const recibido = datos.recibido ?? total;
    if (recibido < total) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        'EFECTIVO_INSUFICIENTE',
        `Te dieron menos del total: faltan ${formatRD(total - recibido)}.`,
      );
    }
    return { recibido, devuelta: recibido - total };
  }

  private async validarCliente(
    tx: Tx,
    negocioId: string,
    clienteId: string | null | undefined,
  ): Promise<string | null> {
    if (!clienteId) return null;
    const cliente = await tx.cliente.findFirst({
      where: { id: clienteId, negocioId },
      select: { nombre: true, activo: true },
    });
    if (!cliente) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'CLIENTE_NO_ENCONTRADO',
        'Ese cliente no existe en tu negocio.',
      );
    }
    if (!cliente.activo) {
      throw new AppException(
        HttpStatus.CONFLICT,
        'CLIENTE_INACTIVO',
        ` está desactivado. Actívalo para fiarle.`,
      );
    }
    return clienteId;
  }
}
