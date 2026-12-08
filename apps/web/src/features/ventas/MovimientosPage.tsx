import { diaEnRD, type MetodoPago } from '@cuadre/shared';
import { ChevronLeft, ChevronRight, Minus, Receipt as IconoTicket } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { Amount, Aviso, Chip, EmptyState, Encabezado } from '../../components/ui';
import { useSesion } from '../auth/sesion';
import { useGastos } from '../gastos/gastos-api';
import { useUsaFiado } from '../negocio/negocio-api';
import { FilaGasto, FilaVenta } from './FilasMovimiento';
import { juntarMovimientos } from './movimientos';
import { nombreMetodo } from './ticket';
import { useVentas } from './ventas-api';

const METODOS: MetodoPago[] = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'FIADO'];
type Tipo = 'ventas' | 'gastos';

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

/** Pantalla 6 (sección 6): ventas y gastos por día, con filtros de tipo y de método. */
export function MovimientosPage() {
  const hoy = diaEnRD();
  const [params, setParams] = useSearchParams();
  const diaParam = params.get('dia');
  const dia = diaParam && /^\d{4}-\d{2}-\d{2}$/.test(diaParam) && diaParam <= hoy ? diaParam : hoy;
  // Los gastos solo los ve el dueño: para el cajero aquí solo hay ventas.
  const esDueno = useSesion((s) => s.usuario?.rol === 'DUENO');
  const tipoParam = params.get('tipo');
  const tipo: Tipo | undefined = !esDueno
    ? 'ventas'
    : tipoParam === 'ventas' || tipoParam === 'gastos'
      ? tipoParam
      : undefined;
  const metodoParam = params.get('metodo');
  // Los gastos nunca son fiados; sin fiado en el negocio, el filtro tampoco sale.
  const usaFiado = useUsaFiado();
  const sinFiado = (m: MetodoPago) => !(m === 'FIADO' && (tipo === 'gastos' || !usaFiado));
  const metodo = METODOS.find((m) => m === metodoParam && sinFiado(m));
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

  const movimientos = juntarMovimientos(
    conVentas ? ventas.data?.ventas : undefined,
    conGastos ? gastos.data?.gastos : undefined,
  );

  const botonDia =
    'flex h-12 w-12 items-center justify-center rounded-md border border-line-strong hover:bg-surface-sunken disabled:opacity-40';

  return (
    <div className="flex flex-col gap-4">
      <Encabezado
        titulo="Movimientos"
        accion={
          esDueno && (
            <Link
              to="/gastos/nuevo"
              className="inline-flex h-12 items-center gap-2 rounded-md border border-line-strong px-4 text-base font-bold text-ink hover:bg-surface-sunken"
            >
              <Minus size={20} strokeWidth={1.75} aria-hidden />
              Nuevo gasto
            </Link>
          )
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

      {esDueno && (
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
      )}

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
        {METODOS.filter(sinFiado).map((m) => (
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
