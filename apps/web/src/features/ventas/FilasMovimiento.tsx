import { type GastoDatos, numeroVenta, type VentaResumen } from '@cuadre/shared';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { Amount, Badge } from '../../components/ui';
import { cn } from '../../lib/cn';
import { nombreMetodo } from './ticket';

const hora = new Intl.DateTimeFormat('es-DO', {
  timeZone: 'America/Santo_Domingo',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const claseFila =
  'flex min-h-16 items-center gap-3 border-b border-line py-3 hover:bg-surface-sunken';

export function FilaVenta({ venta }: { venta: VentaResumen }) {
  const anulada = venta.estado === 'ANULADA';
  return (
    <li>
      <Link to={`/ventas/${venta.id}`} className={claseFila}>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-cuerpo font-semibold">
            Venta {numeroVenta(venta.numero)}
            {venta.cliente && <span className="font-medium"> · {venta.cliente.nombre}</span>}
          </span>
          <span className="text-sm text-ink-muted tabular">
            {hora.format(new Date(venta.creadaEn))} · {nombreMetodo(venta.metodoPago)} ·{' '}
            {venta.lineas} {venta.lineas === 1 ? 'línea' : 'líneas'}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <Amount
            cents={venta.total}
            tipo={anulada ? 'neutro' : 'ingreso'}
            className={cn(anulada && 'text-ink-muted line-through')}
          />
          {anulada && <Badge variant="vencido">Anulada</Badge>}
        </span>
        <ChevronRight size={20} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
      </Link>
    </li>
  );
}

export function FilaGasto({ gasto }: { gasto: GastoDatos }) {
  return (
    <li>
      <Link to={`/gastos/${gasto.id}`} className={claseFila}>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-cuerpo font-semibold">Gasto · {gasto.concepto}</span>
          <span className="text-sm text-ink-muted tabular">
            {[
              hora.format(new Date(gasto.creadoEn)),
              nombreMetodo(gasto.metodoPago),
              gasto.categoria,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </span>
        <Amount cents={gasto.monto} tipo="gasto" />
        <ChevronRight size={20} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
      </Link>
    </li>
  );
}
