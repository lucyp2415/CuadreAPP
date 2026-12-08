import { fechaLimiteCambio, type NegocioDatos, type VentaDatos } from '@cuadre/shared';
import type { ReceiptProps } from '../../components/ui';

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
    vendedor: venta.vendedor?.nombre ?? null,
    cambiosHasta:
      venta.estado === 'ANULADA'
        ? null
        : fechaLimiteCambio(new Date(venta.creadaEn), negocio.diasCambio),
    anulada: venta.estado === 'ANULADA',
  };
}
