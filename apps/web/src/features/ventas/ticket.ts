import {
  formatPorcentaje,
  formatRD,
  type NegocioDatos,
  numeroVenta,
  type VentaDatos,
} from '@cuadre/shared';
import type { ReceiptProps } from '../../components/ui';
import { formatFechaHora } from '../../lib/fechas';

const METODO = {
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta',
  TRANSFERENCIA: 'Transferencia',
  FIADO: 'Fiado',
  MIXTO: 'Combinado',
} as const;

export function nombreMetodo(metodo: VentaDatos['metodoPago']): string {
  return METODO[metodo];
}

/** Props del componente `Receipt` a partir de la venta que devolvió la API. */
export function propsTicket(
  venta: VentaDatos,
  negocio: NegocioDatos,
): Omit<ReceiptProps, 'className'> {
  return {
    negocio,
    numero: venta.numero,
    fecha: new Date(venta.creadaEn),
    items: venta.items.map(({ cantidad, nombre, total }) => ({ cantidad, nombre, total })),
    subtotal: venta.subtotal,
    itbis: venta.itbis,
    descuento: venta.descuento,
    descuentoPct: venta.descuentoPct,
    total: venta.total,
    metodoPago: venta.metodoPago,
    pagos: venta.pagos,
    recibido: venta.recibido,
    devuelta: venta.devuelta,
    cliente: venta.cliente?.nombre ?? null,
    anulada: venta.estado === 'ANULADA',
  };
}

/** Ticket en texto plano para compartir por WhatsApp (los asteriscos ponen negrita). */
export function textoTicket(venta: VentaDatos, negocio: NegocioDatos): string {
  const lineas = [
    `*${negocio.nombre}*`,
    ...(negocio.rnc ? [`RNC ${negocio.rnc}`] : []),
    `Venta ${numeroVenta(venta.numero)} · ${formatFechaHora(new Date(venta.creadaEn))}`,
    ...(venta.estado === 'ANULADA' ? ['*VENTA ANULADA*'] : []),
    '',
    ...venta.items.map((i) => `${String(i.cantidad)} × ${i.nombre} … ${formatRD(i.total)}`),
    '',
    `Subtotal: ${formatRD(venta.subtotal)}`,
    ...(venta.descuento > 0
      ? [`Descuento (${formatPorcentaje(venta.descuentoPct)}): ${formatRD(-venta.descuento)}`]
      : []),
    `ITBIS: ${formatRD(venta.itbis)}`,
    `*Total: ${formatRD(venta.total)}*`,
    `Pago: ${nombreMetodo(venta.metodoPago)}`,
    ...(venta.metodoPago === 'MIXTO'
      ? venta.pagos.map((p) => `  ${nombreMetodo(p.metodo)}: ${formatRD(p.monto)}`)
      : []),
    ...(venta.recibido !== null ? [`Efectivo: ${formatRD(venta.recibido)}`] : []),
    ...(venta.devuelta !== null ? [`Devuelta: ${formatRD(venta.devuelta)}`] : []),
    '',
    'Gracias por su compra · Hecho con Cuadre',
  ];
  return lineas.join('\n');
}

/** Enlace `wa.me` con el ticket prellenado (la persona elige el chat). */
export function enlaceWhatsApp(venta: VentaDatos, negocio: NegocioDatos): string {
  return `https://wa.me/?text=${encodeURIComponent(textoTicket(venta, negocio))}`;
}
