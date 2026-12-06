import { diaEnRD, formatRD } from '@cuadre/shared';
import { LockKeyhole, Minus, Plus, Receipt, Wallet } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { Amount, Aviso, Button, EmptyState } from '../../components/ui';
import { formatFechaHora } from '../../lib/fechas';
import { useSesion } from '../auth/sesion';
import { useCajaActual } from '../caja/caja-api';
import { AbrirCaja } from '../caja/CajaPage';
import { useGastos } from '../gastos/gastos-api';
import { useResumen } from '../reportes/reportes-api';
import { FilaGasto, FilaVenta } from '../ventas/FilasMovimiento';
import { juntarMovimientos } from '../ventas/movimientos';
import { useVentas } from '../ventas/ventas-api';

const ULTIMOS = 5;

const claseAccion =
  'inline-flex h-12 items-center justify-center gap-2 rounded-md px-4 text-base font-bold';

/**
 * El turno de caja en Inicio: cerrada, se abre aquí mismo con el monto para la devuelta;
 * abierta, muestra lo vendido en el turno y lleva a ver o cerrar la caja (con su recibo).
 */
function EstadoCaja() {
  const caja = useCajaActual();
  const navigate = useNavigate();
  if (!caja.data) return null;
  const abierta = caja.data.caja;
  if (!abierta) return <AbrirCaja />;
  const r = abierta.resumen;
  return (
    <section
      aria-label="Turno de caja"
      className="flex flex-col gap-3 rounded-lg border border-line bg-surface-raised p-4 shadow-card"
    >
      <div className="flex items-center gap-3">
        <Wallet size={24} strokeWidth={1.75} aria-hidden className="text-brand" />
        <span className="flex flex-col">
          <span className="text-cuerpo font-semibold">Caja abierta</span>
          <span className="text-sm text-ink-muted">
            Abrió {abierta.abiertaPor.nombre} · {formatFechaHora(new Date(abierta.abiertaEn))}
          </span>
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-3">
        <div className="flex flex-col">
          <dt className="text-sm text-ink-muted">
            Vendido en el turno ({r.cantidadVentas} {r.cantidadVentas === 1 ? 'venta' : 'ventas'})
          </dt>
          <dd>
            <Amount cents={r.totalVentas} tipo="ingreso" />
          </dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-sm text-ink-muted">Efectivo esperado</dt>
          <dd>
            <Amount cents={r.efectivoEsperado} />
          </dd>
        </div>
      </dl>
      <div className="grid grid-cols-2 gap-3">
        <Link
          to="/caja"
          className={`${claseAccion} border border-line-strong text-ink hover:bg-surface-sunken`}
        >
          Ver caja
        </Link>
        <Button
          variant="secondary"
          onClick={() => {
            void navigate('/caja', { state: { cerrar: true } });
          }}
        >
          <LockKeyhole size={20} strokeWidth={1.75} aria-hidden />
          Cerrar caja
        </Button>
      </div>
    </section>
  );
}
/** Pantalla 2 (sección 6): balance del día, caja, accesos rápidos y últimos movimientos. */
export function InicioPage() {
  const usuario = useSesion((s) => s.usuario);
  const negocio = useSesion((s) => s.negocio);
  const hoy = diaEnRD();
  const rango = { desde: hoy, hasta: hoy };
  const resumen = useResumen(rango);
  const ventas = useVentas(rango);
  // Los gastos solo los ve el dueño; el cajero ve lo vendido.
  const esDueno = usuario?.rol === 'DUENO';
  const gastos = useGastos(rango, esDueno);
  const r = resumen.data;

  const ultimos = juntarMovimientos(ventas.data?.ventas, esDueno ? gastos.data?.gastos : []).slice(
    0,
    ULTIMOS,
  );
  const balance = r?.balance ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-etiqueta text-ink-muted">{negocio?.nombre}</p>
        <h1 className="text-titulo-1">¡Hola, {usuario?.nombre.split(' ')[0]}!</h1>
      </div>

      {resumen.isError && <Aviso tipo="error">{resumen.error.message}</Aviso>}

      {/* Bloque `night`: texto claro sobre el fondo oscuro de marca en los dos temas. */}
      {esDueno ? (
        <section
          aria-label="Balance de hoy"
          className="flex flex-col gap-1 rounded-lg bg-night px-5 py-6 text-surface dark:text-ink"
        >
          <span className="text-etiqueta opacity-80">Balance de hoy</span>
          <span aria-live="polite" className="text-monto-xl tabular">
            {r ? formatRD(balance, { signo: true }) : '…'}
          </span>
          <span className="text-sm opacity-80">Ventas menos gastos de hoy</span>
        </section>
      ) : (
        <Link
          to="/movimientos?tipo=ventas"
          aria-label="Ventas de hoy"
          className="flex flex-col gap-1 rounded-lg bg-night px-5 py-6 text-surface dark:text-ink"
        >
          <span className="text-etiqueta opacity-80">Ventas de hoy</span>
          <span aria-live="polite" className="text-monto-xl tabular">
            {r ? formatRD(r.ventas.total) : '…'}
          </span>
          <span className="text-sm opacity-80">
            {r
              ? `${String(r.ventas.cantidad)} ${r.ventas.cantidad === 1 ? 'venta' : 'ventas'}`
              : '…'}
          </span>
        </Link>
      )}

      {esDueno && (
        <div className="grid grid-cols-2 gap-3">
          <Link
            to="/movimientos?tipo=ventas"
            className="flex flex-col gap-1 rounded-lg border border-line bg-surface-raised p-4 shadow-card hover:bg-surface-sunken"
          >
            <span className="text-etiqueta">Ventas</span>
            <Amount cents={r?.ventas.total ?? 0} tipo="ingreso" />
            <span className="text-sm text-ink-muted">
              {r
                ? `${String(r.ventas.cantidad)} ${r.ventas.cantidad === 1 ? 'venta' : 'ventas'}`
                : '…'}
            </span>
          </Link>
          <Link
            to="/movimientos?tipo=gastos"
            className="flex flex-col gap-1 rounded-lg border border-line bg-surface-raised p-4 shadow-card hover:bg-surface-sunken"
          >
            <span className="text-etiqueta">Gastos</span>
            <Amount cents={r?.gastos.total ?? 0} tipo="gasto" />
            <span className="text-sm text-ink-muted">
              {r
                ? `${String(r.gastos.cantidad)} ${r.gastos.cantidad === 1 ? 'gasto' : 'gastos'}`
                : '…'}
            </span>
          </Link>
        </div>
      )}

      <EstadoCaja />

      <div className={esDueno ? 'grid grid-cols-2 gap-3' : 'grid gap-3'}>
        <Link
          to="/vender"
          className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-brand px-4 text-base font-bold text-on-brand hover:bg-brand-strong"
        >
          <Plus size={20} strokeWidth={1.75} aria-hidden />
          Nueva venta
        </Link>
        {esDueno && (
          <Link
            to="/gastos/nuevo"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-md border border-line-strong px-4 text-base font-bold text-ink hover:bg-surface-sunken"
          >
            <Minus size={20} strokeWidth={1.75} aria-hidden />
            Nuevo gasto
          </Link>
        )}
      </div>

      <section aria-labelledby="titulo-ultimos" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h2 id="titulo-ultimos" className="text-titulo-2">
            Últimos movimientos
          </h2>
          <Link
            to="/movimientos"
            className="inline-flex h-12 items-center px-2 text-etiqueta font-bold text-ink hover:underline"
          >
            Ver todos
          </Link>
        </div>
        {ventas.data && (!esDueno || gastos.data) && ultimos.length === 0 ? (
          <EmptyState icon={Receipt} titulo="Todavía no hay movimientos hoy">
            {esDueno
              ? 'Las ventas y los gastos de hoy aparecen aquí.'
              : 'Las ventas de hoy aparecen aquí.'}
          </EmptyState>
        ) : (
          <ul aria-label="Últimos movimientos">
            {ultimos.map((m) =>
              m.tipo === 'venta' ? (
                <FilaVenta key={`v-${m.venta.id}`} venta={m.venta} />
              ) : (
                <FilaGasto key={`g-${m.gasto.id}`} gasto={m.gasto} />
              ),
            )}
          </ul>
        )}
      </section>
    </div>
  );
}
