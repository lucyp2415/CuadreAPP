import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type AnularVenta,
  calcularVenta,
  type CrearVenta,
  formatRD,
  type LineaConPrecio,
  type ListarVentas,
  type MetodoPago,
  type PagoVenta,
  type ListaVentas,
  MONTO_MAXIMO,
  nombreCliente,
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
  pagos: { select: { metodo: true, monto: true }, orderBy: { metodo: 'asc' } },
  recibido: true,
  devuelta: true,
  estado: true,
  motivoAnulacion: true,
  usuario: { select: { id: true, nombre: true } },
  cliente: { select: { id: true, nombre: true, apellido: true } },
  vendedor: { select: { id: true, nombre: true } },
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
      precioLista: true,
      itbis: true,
      total: true,
    },
    orderBy: { id: 'asc' },
  },
} as const;

type VentaFila = Prisma.VentaGetPayload<{ select: typeof VENTA_DETALLE_SELECT }>;

/** Las partes nunca son MIXTO (eso es la venta entera). */
function partes(pagos: { metodo: MetodoPago; monto: number }[]): PagoVenta[] {
  return pagos.map(({ metodo, monto }) => {
    if (metodo === 'MIXTO') throw new Error('Parte de pago MIXTO');
    return { metodo, monto };
  });
}

/** El cliente va con su nombre completo (nombre y apellido). */
function refCliente(
  c: { id: string; nombre: string; apellido: string | null } | null,
): VentaDatos['cliente'] {
  return c ? { id: c.id, nombre: nombreCliente(c) } : null;
}

function aDatos(v: VentaFila): VentaDatos {
  return {
    ...v,
    cliente: refCliente(v.cliente),
    pagos: partes(v.pagos),
    creadaEn: v.creadaEn.toISOString(),
  };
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
        { preciosIncluyenItbis: boolean; permitirVentaSinStock: boolean; usaFiado: boolean }[]
      >`SELECT "preciosIncluyenItbis", "permitirVentaSinStock", "usaFiado" FROM "Negocio" WHERE id = ${negocioId} FOR UPDATE`;
      if (!negocio) {
        throw new AppException(
          HttpStatus.NOT_FOUND,
          'NEGOCIO_NO_ENCONTRADO',
          'No encontramos tu negocio. Entra de nuevo.',
        );
      }
      if (datos.metodoPago === 'FIADO' && !negocio.usaFiado) {
        throw new AppException(
          HttpStatus.CONFLICT,
          'FIADO_APAGADO',
          'El fiado está apagado en este negocio. Actívalo en Ajustes para vender fiado.',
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
      const vendedor = await this.validarVendedor(tx, negocioId, datos.vendedorId);

      const ultima = await tx.venta.aggregate({ where: { negocioId }, _max: { numero: true } });

      return tx.venta.create({
        data: {
          negocioId,
          usuarioId,
          clienteId,
          vendedorId: vendedor?.id ?? null,
          sesionCajaId: cajaId,
          numero: (ultima._max.numero ?? 0) + 1,
          metodoPago: datos.metodoPago,
          subtotal: totales.subtotal,
          descuento: totales.descuento,
          descuentoPct,
          itbis: totales.itbis,
          total: totales.total,
          recibido: pago.recibido,
          devuelta: pago.devuelta,
          pagos: { create: pago.partes.map((p) => ({ ...p, negocioId })) },
          items: {
            create: totales.lineas.map((l, i) => ({
              productoId: lineas[i]?.productoId ?? null,
              nombre: l.nombre,
              cantidad: l.cantidad,
              precioUnit: l.precioUnit,
              precioLista: lineas[i]?.precioLista ?? null,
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
      // Una venta combinada sale en cada uno de sus métodos.
      ...(query.metodo ? { pagos: { some: { metodo: query.metodo } } } : {}),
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
      cliente: refCliente(v.cliente),
      pagos: partes(v.pagos),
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
  ): Promise<
    (LineaConPrecio & {
      productoId: string | null;
      costoUnit: number | null;
      precioLista: number | null;
    })[]
  > {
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
        // Precio cambiado al vender (dueño o cajero): se cobra ese y se guarda el normal.
        const cambiado = item.precioUnit !== undefined && item.precioUnit !== p.precio;
        return {
          productoId: p.id,
          nombre: p.nombre,
          cantidad: item.cantidad,
          precioUnit: cambiado ? (item.precioUnit ?? p.precio) : p.precio,
          precioLista: cambiado ? p.precio : null,
          costoUnit: p.costo,
          tasa,
        };
      }
      return {
        productoId: null,
        nombre: item.nombre,
        cantidad: item.cantidad,
        precioUnit: item.precioUnit,
        precioLista: null,
        costoUnit: null,
        tasa: item.itbis,
      };
    });
  }

  /**
   * Reparte el total entre métodos y calcula la devuelta. Con un solo método, una parte con el
   * total. Con MIXTO, las partes tienen que sumar exactamente el total. Lo recibido en efectivo
   * (si hay efectivo) no puede ser menor que esa parte; la devuelta sale solo de ahí.
   */
  private calcularPago(
    datos: CrearVenta,
    total: number,
  ): { recibido: number | null; devuelta: number | null; partes: PagoVenta[] } {
    const partes: PagoVenta[] =
      datos.metodoPago === 'MIXTO'
        ? (datos.pagos ?? []).map((p) => ({ metodo: p.metodo, monto: p.monto }))
        : [{ metodo: datos.metodoPago, monto: total }];
    if (datos.metodoPago === 'MIXTO') {
      const suma = partes.reduce((s, p) => s + p.monto, 0);
      if (suma !== total) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          'PAGOS_NO_CUADRAN',
          suma < total
            ? `Los pagos suman ${formatRD(suma)} y la venta es de ${formatRD(total)}: faltan ${formatRD(total - suma)}.`
            : `Los pagos suman ${formatRD(suma)} y la venta es de ${formatRD(total)}: sobran ${formatRD(suma - total)}.`,
        );
      }
    }

    const efectivo = partes.find((p) => p.metodo === 'EFECTIVO')?.monto;
    if (efectivo === undefined) return { recibido: null, devuelta: null, partes };
    const recibido = datos.recibido ?? efectivo;
    if (recibido < efectivo) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        'EFECTIVO_INSUFICIENTE',
        datos.metodoPago === 'MIXTO'
          ? `Te dieron menos de lo que va en efectivo: faltan ${formatRD(efectivo - recibido)}.`
          : `Te dieron menos del total: faltan ${formatRD(efectivo - recibido)}.`,
      );
    }
    return { recibido, devuelta: recibido - efectivo, partes };
  }

  /**
   * Quién atendió. Si el negocio tiene vendedores activos, elegir uno es obligatorio
   * (400 `VENDEDOR_REQUERIDO`). La comisión ya no se guarda por venta: sale de los rangos.
   */
  private async validarVendedor(
    tx: Tx,
    negocioId: string,
    vendedorId: string | null | undefined,
  ): Promise<{ id: string } | null> {
    if (!vendedorId) {
      const activos = await tx.vendedor.count({ where: { negocioId, activo: true } });
      if (activos > 0) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          'VENDEDOR_REQUERIDO',
          'Elige quién atendió esta venta.',
        );
      }
      return null;
    }
    const vendedor = await tx.vendedor.findFirst({
      where: { id: vendedorId, negocioId },
      select: { id: true, nombre: true, activo: true },
    });
    if (!vendedor) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'VENDEDOR_NO_ENCONTRADO',
        'Ese vendedor no existe en tu negocio.',
      );
    }
    if (!vendedor.activo) {
      throw new AppException(
        HttpStatus.CONFLICT,
        'VENDEDOR_INACTIVO',
        `${vendedor.nombre} está desactivado. Elige otro vendedor.`,
      );
    }
    return { id: vendedor.id };
  }

  private async validarCliente(
    tx: Tx,
    negocioId: string,
    clienteId: string | null | undefined,
  ): Promise<string | null> {
    if (!clienteId) return null;
    const cliente = await tx.cliente.findFirst({
      where: { id: clienteId, negocioId },
      select: { nombre: true, apellido: true, activo: true },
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
        `${nombreCliente(cliente)} está desactivado. Actívalo en Clientes para usarlo en una venta.`,
      );
    }
    return clienteId;
  }
}
