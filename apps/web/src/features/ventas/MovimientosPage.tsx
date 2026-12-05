import {
  diaEnRD,
  type GastoDatos,
  type MetodoPago,
  numeroVenta,
  type VentaResumen,
} from '@cuadre/shared';
import { ChevronLeft, ChevronRight, Minus, Receipt as IconoTicket } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { Amount, Aviso, Badge, Chip, EmptyState, Encabezado } from '../../components/ui';
import { cn } from '../../lib/cn';
import { useGastos } from '../gastos/gastos-api';
import { nombreMetodo } from './ticket';
import { useVentas } from './ventas-api';

const METODOS: MetodoPago[] = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'FIADO'];
type Tipo = 'ventas' | 'gastos';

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

const claseFila =
  'flex min-h-16 items-center gap-3 border-b border-line py-3 hover:bg-surface-sunken';

function FilaVenta({ venta }: { venta: VentaResumen }) {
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

function FilaGasto({ gasto }: { gasto: GastoDatos }) {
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

type Movimiento =
  | { tipo: 'venta'; fecha: string; venta: VentaResumen }
  | { tipo: 'gasto'; fecha: string; gasto: GastoDatos };

/** Pantalla 6 (sección 6): ventas y gastos por día, con filtros de tipo y de método. */
export function MovimientosPage() {
  const hoy = diaEnRD();
  const [params, setParams] = useSearchParams();
  const diaParam = params.get('dia');
  const dia = diaParam && /^\d{4}-\d{2}-\d{2}$/.test(diaParam) && diaParam <= hoy ? diaParam : hoy;
  const tipoParam = params.get('tipo');
  const tipo: Tipo | undefined =
    tipoParam === 'ventas' || tipoParam === 'gastos' ? tipoParam : undefined;
  const metodoParam = params.get('metodo');
  // Los gastos nunca son fiados.
  const metodo = METODOS.find((m) => m === metodoParam && !(tipo === 'gastos' && m === 'FIADO'));
  const aviso = (useLocation().state as { aviso?: string } | null)?.aviso;

  const conVentas = tipo !== 'gastos';
  const conGastos = tipo !== 'ventas' && metodo !== 'FIADO';
  const ventas = useVentas({ desde: dia, hasta: dia, metodo }, conVentas);
  const gastos = useGastos({ desde: dia, hasta: dia, metodo }, conGastos);

  const cambiar = (cambio: { dia?: string; metodo?: MetodoPago | null; tipo?: Tipo | null }) => {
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
        if (cambio.tipo !== undefined) {
          if (cambio.tipo) nuevo.set('tipo', cambio.tipo);
          else nuevo.delete('tipo');
        }
        return nuevo;
      },
      { replace: true },
    );
  };

  const error = (conVentas ? ventas.error : null) ?? (conGastos ? gastos.error : null);
  const listo = (!conVentas || ventas.data) && (!conGastos || gastos.data);

  const movimientos: Movimiento[] = [
    ...(conVentas
      ? (ventas.data?.ventas ?? []).map((v) => ({
          tipo: 'venta' as const,
          fecha: v.creadaEn,
          venta: v,
        }))
      : []),
    ...(conGastos
      ? (gastos.data?.gastos ?? []).map((g) => ({
          tipo: 'gasto' as const,
          fecha: g.creadoEn,
          gasto: g,
        }))
      : []),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha));

  const botonDia =
    'flex h-12 w-12 items-center justify-center rounded-md border border-line-strong hover:bg-surface-sunken disabled:opacity-40';

  return (
    <div className="flex flex-col gap-4">
      <Encabezado
        titulo="Movimientos"
        accion={
          <Link
            to="/gastos/nuevo"
            className="inline-flex h-12 items-center gap-2 rounded-md border border-line-strong px-4 text-base font-bold text-ink hover:bg-surface-sunken"
          >
            <Minus size={20} strokeWidth={1.75} aria-hidden />
            Nuevo gasto
          </Link>
        }
      />

      <div aria-live="polite">{aviso && <Aviso tipo="exito">{aviso}</Aviso>}</div>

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

      <div role="group" aria-label="Ver" className="flex gap-2">
        <Chip
          activo={!tipo}
          onClick={() => {
            cambiar({ tipo: null });
          }}
        >
          Todo
        </Chip>
        <Chip
          activo={tipo === 'ventas'}
          onClick={() => {
            cambiar({ tipo: tipo === 'ventas' ? null : 'ventas' });
          }}
        >
          Ventas
        </Chip>
        <Chip
          activo={tipo === 'gastos'}
          onClick={() => {
            cambiar({
              tipo: tipo === 'gastos' ? null : 'gastos',
              metodo: metodo === 'FIADO' ? null : undefined,
            });
          }}
        >
          Gastos
        </Chip>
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
          Todos los métodos
        </Chip>
        {METODOS.filter((m) => !(tipo === 'gastos' && m === 'FIADO')).map((m) => (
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

      {error ? (
        <Aviso tipo="error">{error.message}</Aviso>
      ) : !listo ? (
        <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando movimientos…</p>
      ) : (
        <>
          <section
            aria-label="Resumen del día"
            className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised px-4 shadow-card"
          >
            {conVentas && ventas.data && (
              <div className="flex items-center justify-between gap-3 py-3">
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
              </div>
            )}
            {conGastos && gastos.data && (
              <div className="flex items-center justify-between gap-3 py-3">
                <span className="flex flex-col">
                  <span className="text-etiqueta">Gastos</span>
                  <span className="text-sm text-ink-muted tabular">
                    {gastos.data.resumen.cantidad}{' '}
                    {gastos.data.resumen.cantidad === 1 ? 'gasto' : 'gastos'}
                  </span>
                </span>
                <Amount cents={gastos.data.resumen.total} tipo="gasto" />
              </div>
            )}
          </section>

          {movimientos.length === 0 ? (
            <EmptyState icon={IconoTicket} titulo="No hay movimientos este día">
              {metodo ? `Nada con ${nombreMetodo(metodo).toLowerCase()}.` : undefined}
            </EmptyState>
          ) : (
            <ul aria-label="Movimientos">
              {movimientos.map((m) =>
                m.tipo === 'venta' ? (
                  <FilaVenta key={`v-${m.venta.id}`} venta={m.venta} />
                ) : (
                  <FilaGasto key={`g-${m.gasto.id}`} gasto={m.gasto} />
                ),
              )}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
