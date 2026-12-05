import { diaEnRD, type MetodoPago, numeroVenta, type VentaResumen } from '@cuadre/shared';
import { ChevronLeft, ChevronRight, Receipt as IconoTicket } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { Amount, Aviso, Badge, Chip, EmptyState, Encabezado } from '../../components/ui';
import { cn } from '../../lib/cn';
import { nombreMetodo } from './ticket';
import { useVentas } from './ventas-api';

const METODOS: MetodoPago[] = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'FIADO'];

const hora = new Intl.DateTimeFormat('es-DO', {
  timeZone: 'America/Santo_Domingo',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const diaLargo = new Intl.DateTimeFormat('es-DO', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

/** Suma `dias` a un día `AAAA-MM-DD`. */
function moverDia(dia: string, dias: number): string {
  const fecha = new Date(`${dia}T12:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

function nombreDia(dia: string, hoy: string): string {
  if (dia === hoy) return 'Hoy';
  if (dia === moverDia(hoy, -1)) return 'Ayer';
  const texto = diaLargo.format(new Date(`${dia}T12:00:00Z`));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function FilaVenta({ venta }: { venta: VentaResumen }) {
  const anulada = venta.estado === 'ANULADA';
  return (
    <li>
      <Link
        to={`/ventas/${venta.id}`}
        className="flex min-h-16 items-center gap-3 border-b border-line py-3 hover:bg-surface-sunken"
      >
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
            className={cn('text-cuerpo', anulada && 'text-ink-muted line-through')}
          />
          {anulada && <Badge variant="vencido">Anulada</Badge>}
        </span>
        <ChevronRight size={20} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
      </Link>
    </li>
  );
}

/** Pantalla 6 (sección 6): ventas por día con filtro de método. Los gastos llegan en la Fase 5. */
export function MovimientosPage() {
  const hoy = diaEnRD();
  const [params, setParams] = useSearchParams();
  const diaParam = params.get('dia');
  const dia = diaParam && /^\d{4}-\d{2}-\d{2}$/.test(diaParam) && diaParam <= hoy ? diaParam : hoy;
  const metodoParam = params.get('metodo');
  const metodo = METODOS.find((m) => m === metodoParam);

  const ventas = useVentas({ desde: dia, hasta: dia, metodo });

  const cambiar = (cambio: { dia?: string; metodo?: MetodoPago | null }) => {
    setParams(
      (actual) => {
        const nuevo = new URLSearchParams(actual);
        if (cambio.dia !== undefined) {
          if (cambio.dia === hoy) nuevo.delete('dia');
          else nuevo.set('dia', cambio.dia);
        }
        if (cambio.metodo !== undefined) {
          if (cambio.metodo) nuevo.set('metodo', cambio.metodo);
          else nuevo.delete('metodo');
        }
        return nuevo;
      },
      { replace: true },
    );
  };

  const botonDia =
    'flex h-12 w-12 items-center justify-center rounded-md border border-line-strong hover:bg-surface-sunken disabled:opacity-40';

  return (
    <div className="flex flex-col gap-4">
      <Encabezado titulo="Movimientos" />

      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Día anterior"
          className={botonDia}
          onClick={() => {
            cambiar({ dia: moverDia(dia, -1) });
          }}
        >
          <ChevronLeft size={20} strokeWidth={1.75} aria-hidden />
        </button>
        <label className="flex flex-1 flex-col items-center">
          <span className="text-titulo-2">{nombreDia(dia, hoy)}</span>
          <input
            type="date"
            aria-label="Elegir día"
            value={dia}
            max={hoy}
            onChange={(e) => {
              if (e.target.value) cambiar({ dia: e.target.value });
            }}
            className="h-12 rounded-md bg-transparent px-2 text-center text-sm text-ink-muted"
          />
        </label>
        <button
          type="button"
          aria-label="Día siguiente"
          className={botonDia}
          disabled={dia >= hoy}
          onClick={() => {
            cambiar({ dia: moverDia(dia, 1) });
          }}
        >
          <ChevronRight size={20} strokeWidth={1.75} aria-hidden />
        </button>
      </div>

      <div
        role="group"
        aria-label="Filtrar por método de pago"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
      >
        <Chip
          activo={!metodo}
          onClick={() => {
            cambiar({ metodo: null });
          }}
        >
          Todos
        </Chip>
        {METODOS.map((m) => (
          <Chip
            key={m}
            activo={metodo === m}
            onClick={() => {
              cambiar({ metodo: metodo === m ? null : m });
            }}
          >
            {nombreMetodo(m)}
          </Chip>
        ))}
      </div>

      {ventas.isError ? (
        <Aviso tipo="error">{ventas.error.message}</Aviso>
      ) : !ventas.data ? (
        <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando ventas…</p>
      ) : (
        <>
          <section
            aria-label="Resumen del día"
            className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-raised p-4 shadow-card"
          >
            <span className="flex flex-col">
              <span className="text-etiqueta">Ventas</span>
              <span className="text-sm text-ink-muted tabular">
                {ventas.data.resumen.cantidad}{' '}
                {ventas.data.resumen.cantidad === 1 ? 'venta' : 'ventas'}
                {ventas.data.resumen.anuladas > 0 &&
                  ` · ${String(ventas.data.resumen.anuladas)} ${ventas.data.resumen.anuladas === 1 ? 'anulada' : 'anuladas'}`}
              </span>
            </span>
            <Amount cents={ventas.data.resumen.total} tipo="ingreso" />
          </section>

          {ventas.data.ventas.length === 0 ? (
            <EmptyState icon={IconoTicket} titulo="No hay ventas este día">
              {metodo ? `Ninguna venta con ${nombreMetodo(metodo).toLowerCase()}.` : undefined}
            </EmptyState>
          ) : (
            <ul aria-label="Ventas">
              {ventas.data.ventas.map((v) => (
                <FilaVenta key={v.id} venta={v} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
