import { formatPorcentaje, formatRD, type MetodoPago, numeroVenta } from '@cuadre/shared';
import { cn } from '../../lib/cn';
import { formatFecha, formatFechaHora } from '../../lib/fechas';
import { CuadreSimbolo } from './CuadreSimbolo';

export interface ReceiptItem {
  cantidad: number;
  nombre: string;
  /** Importe de la línea en centavos (cantidad × precio). */
  total: number;
}

export interface ReceiptProps {
  negocio: {
    nombre: string;
    rnc?: string | null;
    telefono?: string | null;
    direccion?: string | null;
  };
  numero: number;
  fecha: Date;
  items: ReceiptItem[];
  subtotal: number;
  itbis: number;
  /** Descuento sobre la base (sin ITBIS), en centavos. */
  descuento?: number;
  /** Porcentaje del descuento en centésimas (`1000` = 10 %), para mostrarlo. */
  descuentoPct?: number;
  total: number;
  metodoPago: MetodoPago;
  /** Reparto por método; se lista solo si el pago es combinado (MIXTO). */
  pagos?: { metodo: MetodoPago; monto: number }[];
  /** Efectivo entregado (solo efectivo). */
  recibido?: number | null;
  devuelta?: number | null;
  cliente?: string | null;
  /** Quién vendió. */
  vendedor?: string | null;
  /** Último día para cambios (`null` = el negocio no da días de cambio). */
  cambiosHasta?: Date | null;
  /** Venta anulada: el ticket lo dice arriba, en texto (no solo con color). */
  anulada?: boolean;
  className?: string;
}

const METODO: Record<MetodoPago, string> = {
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta',
  TRANSFERENCIA: 'Transferencia',
  FIADO: 'Fiado',
  MIXTO: 'Combinado',
};

function Linea({
  izquierda,
  derecha,
  fuerte,
}: {
  izquierda: string;
  derecha: string;
  fuerte?: boolean;
}) {
  return (
    <div className={cn('flex justify-between gap-3', fuerte && 'text-cuerpo font-bold')}>
      <span>{izquierda}</span>
      <span className="tabular whitespace-nowrap">{derecha}</span>
    </div>
  );
}

const separador = 'my-3 border-t border-dashed border-line-strong';

/** Ticket de venta en tipografía mono (sección 7). Los montos llegan calculados por el backend. */
export function Receipt({
  negocio,
  numero,
  fecha,
  items,
  subtotal,
  itbis,
  descuento = 0,
  descuentoPct = 0,
  total,
  metodoPago,
  pagos = [],
  recibido,
  devuelta,
  cliente,
  vendedor,
  cambiosHasta,
  anulada = false,
  className,
}: ReceiptProps) {
  return (
    <article
      aria-label={`Ticket de la venta ${numeroVenta(numero)}`}
      className={cn(
        'w-full max-w-xs rounded-md border border-line bg-surface-raised p-4 font-mono text-sm text-ink shadow-card',
        className,
      )}
    >
      <header className="flex flex-col items-center gap-1 text-center">
        <CuadreSimbolo variant="mono" size={28} />
        <p className="text-cuerpo font-bold">{negocio.nombre}</p>
        {negocio.rnc && <p>RNC {negocio.rnc}</p>}
        {negocio.direccion && <p>{negocio.direccion}</p>}
        {negocio.telefono && <p>Tel. {negocio.telefono}</p>}
      </header>

      {anulada && (
        <p className="mt-3 rounded-sm border border-danger bg-danger-soft py-1 text-center font-bold text-danger-ink">
          VENTA ANULADA
        </p>
      )}
      <div className={separador} />
      <Linea izquierda="Factura" derecha={numeroVenta(numero)} fuerte />
      <Linea izquierda="Fecha" derecha={formatFechaHora(fecha)} />
      {vendedor && <Linea izquierda="Vendedor/a" derecha={vendedor} />}
      {cliente && <Linea izquierda="Cliente" derecha={cliente} />}
      <div className={separador} />

      <ul className="flex flex-col gap-1">
        {items.map((item, i) => (
          <li key={i}>
            <Linea izquierda={`${item.cantidad} × ${item.nombre}`} derecha={formatRD(item.total)} />
          </li>
        ))}
      </ul>

      <div className={separador} />
      <Linea izquierda="Subtotal" derecha={formatRD(subtotal)} />
      {descuento > 0 && (
        <Linea
          izquierda={
            descuentoPct > 0 ? `Descuento (${formatPorcentaje(descuentoPct)})` : 'Descuento'
          }
          derecha={formatRD(-descuento)}
        />
      )}
      <Linea izquierda="ITBIS" derecha={formatRD(itbis)} />
      <Linea izquierda="Total" derecha={formatRD(total)} fuerte />
      <div className={separador} />
      <Linea izquierda="Método de pago" derecha={METODO[metodoPago]} />
      {metodoPago === 'MIXTO' &&
        pagos.map((p) => (
          <Linea key={p.metodo} izquierda={`  ${METODO[p.metodo]}`} derecha={formatRD(p.monto)} />
        ))}
      {recibido != null && (
        <Linea
          izquierda={metodoPago === 'MIXTO' ? 'Efectivo recibido' : 'Efectivo'}
          derecha={formatRD(recibido)}
        />
      )}
      {devuelta != null && <Linea izquierda="Devuelta" derecha={formatRD(devuelta)} />}

      <div className={separador} />
      {cambiosHasta && (
        <p className="mb-2 text-center font-bold">Cambios hasta el {formatFecha(cambiosHasta)}</p>
      )}
      <p className="text-center">Gracias por su compra · Hecho con Cuadre</p>
    </article>
  );
}
