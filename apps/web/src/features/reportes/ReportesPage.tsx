import {
  diaEnRD,
  formatRD,
  MAX_DIAS_REPORTE,
  rangoReporteSchema,
  SIGNO_MENOS,
  sumarDias,
} from '@cuadre/shared';
import { BarChart3 } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { Amount, Aviso, Chip, EmptyState, Encabezado } from '../../components/ui';
import { useSesion } from '../auth/sesion';
import { VentasPorVendedor } from '../vendedores/VentasPorVendedor';
import { nombreMetodo } from '../ventas/ticket';
import { fechaCorta } from './formato';
import { GraficoVentasGastos } from './GraficoVentasGastos';
import { type Rango, useProductosTop, useResumen, useVentasPorDia } from './reportes-api';

type Atajo = 'hoy' | '7' | '30' | 'mes' | 'mes-pasado';

function rangoDe(atajo: Atajo, hoy: string): Rango {
  switch (atajo) {
    case 'hoy':
      return { desde: hoy, hasta: hoy };
    case '7':
      return { desde: sumarDias(hoy, -6), hasta: hoy };
    case '30':
      return { desde: sumarDias(hoy, -29), hasta: hoy };
    case 'mes':
      return { desde: `${hoy.slice(0, 8)}01`, hasta: hoy };
    case 'mes-pasado': {
      // El día antes del 1.° de este mes es el último del mes pasado.
      const ultimo = sumarDias(`${hoy.slice(0, 8)}01`, -1);
      return { desde: `${ultimo.slice(0, 8)}01`, hasta: ultimo };
    }
  }
}

const ATAJOS: { valor: Atajo; label: string }[] = [
  { valor: 'hoy', label: 'Hoy' },
  { valor: '7', label: '7 días' },
  { valor: '30', label: '30 días' },
  { valor: 'mes', label: 'Este mes' },
  { valor: 'mes-pasado', label: 'Mes pasado' },
];

const tarjeta =
  'flex flex-col gap-3 rounded-lg border border-line bg-surface-raised p-4 shadow-card';

/** Barra fina (una sola tinta) para comparar partes en una lista: el monto va en texto al lado. */
function Barra({ valor, maximo }: { valor: number; maximo: number }) {
  const ancho = maximo > 0 ? Math.max(2, (valor / maximo) * 100) : 0;
  return (
    <span aria-hidden className="block h-2 w-full rounded-full bg-surface-sunken">
      <span className="block h-2 rounded-full bg-brand" style={{ width: `${String(ancho)}%` }} />
    </span>
  );
}

function Fila({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <dt className="text-cuerpo">{label}</dt>
      <dd className="tabular">{children}</dd>
    </div>
  );
}

/** Pantalla 11 (sección 6): rango de fechas, ventas vs gastos, productos y métodos de pago. */
export function ReportesPage() {
  const esDueno = useSesion((s) => s.usuario?.rol === 'DUENO');
  const hoy = diaEnRD();
  const [params, setParams] = useSearchParams();

  const pedido = { desde: params.get('desde') ?? hoy, hasta: params.get('hasta') ?? hoy };
  const valido = rangoReporteSchema.safeParse(pedido);
  const rango: Rango = valido.success ? valido.data : { desde: hoy, hasta: hoy };
  const errorRango = valido.success ? null : (valido.error.issues[0]?.message ?? null);
  const atajo = ATAJOS.find((a) => {
    const r = rangoDe(a.valor, hoy);
    return r.desde === rango.desde && r.hasta === rango.hasta;
  })?.valor;

  const cambiar = (r: Partial<Rango>) => {
    setParams({ ...pedido, ...r }, { replace: true });
  };

  const resumen = useResumen(rango);
  const porDia = useVentasPorDia(rango);
  const top = useProductosTop(rango);
  const r = resumen.data;
  const maxMetodo = Math.max(0, ...(r?.ventasPorMetodo.map((m) => m.total) ?? []));
  const maxProducto = Math.max(0, ...(top.data?.productos.map((p) => p.cantidad) ?? []));

  return (
    <div className="flex flex-col gap-5">
      <Encabezado titulo="Reportes" volverA="/mas" volverLabel="Volver a Más" />

      <section aria-label="Rango de fechas" className="flex flex-col gap-3">
        <div
          role="group"
          aria-label="Atajos"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
        >
          {ATAJOS.map((a) => (
            <Chip
              key={a.valor}
              activo={atajo === a.valor}
              onClick={() => {
                setParams({ ...rangoDe(a.valor, hoy) }, { replace: true });
              }}
            >
              {a.label}
            </Chip>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-etiqueta">Desde</span>
            <input
              type="date"
              value={pedido.desde}
              max={hoy}
              onChange={(e) => {
                if (e.target.value) cambiar({ desde: e.target.value });
              }}
              className="h-12 rounded-md border border-line-strong bg-surface-raised px-3 text-cuerpo text-ink"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-etiqueta">Hasta</span>
            <input
              type="date"
              value={pedido.hasta}
              max={hoy}
              onChange={(e) => {
                if (e.target.value) cambiar({ hasta: e.target.value });
              }}
              className="h-12 rounded-md border border-line-strong bg-surface-raised px-3 text-cuerpo text-ink"
            />
          </label>
        </div>
        {errorRango && (
          <Aviso tipo="error">
            {errorRango} Mostramos hoy. (Máximo {MAX_DIAS_REPORTE} días.)
          </Aviso>
        )}
      </section>

      {resumen.isError && <Aviso tipo="error">{resumen.error.message}</Aviso>}

      <section aria-label="Resumen" className="grid grid-cols-2 gap-3">
        <div className={esDueno ? tarjeta : `${tarjeta} col-span-2`}>
          <span className="text-etiqueta">Ventas</span>
          <Amount cents={r?.ventas.total ?? 0} tipo="ingreso" />
          <span className="text-sm text-ink-muted">
            {r
              ? `${String(r.ventas.cantidad)} ${r.ventas.cantidad === 1 ? 'venta' : 'ventas'}`
              : '…'}
          </span>
        </div>
        {esDueno && (
          <div className={tarjeta}>
            <span className="text-etiqueta">Gastos</span>
            <Amount cents={r?.gastos.total ?? 0} tipo="gasto" />
            <span className="text-sm text-ink-muted">
              {r
                ? `${String(r.gastos.cantidad)} ${r.gastos.cantidad === 1 ? 'gasto' : 'gastos'}`
                : '…'}
            </span>
          </div>
        )}
        <div className={`${tarjeta} col-span-2`}>
          <span className="text-etiqueta">
            {esDueno ? 'Balance (ventas − gastos)' : 'Total vendido'}
          </span>
          <span className="text-monto-xl tabular">
            {r ? formatRD(esDueno ? r.balance : r.ventas.total, { signo: esDueno }) : '…'}
          </span>
          {r && r.anuladas.cantidad > 0 && (
            <span className="text-sm text-ink-muted">
              No cuenta {r.anuladas.cantidad}{' '}
              {r.anuladas.cantidad === 1 ? 'venta anulada' : 'ventas anuladas'} (
              {formatRD(r.anuladas.total)}).
            </span>
          )}
        </div>
      </section>

      {esDueno && r?.ganancia && (
        <section aria-labelledby="titulo-ganancia" className={tarjeta}>
          <h2 id="titulo-ganancia" className="text-titulo-2">
            Ganancia estimada
          </h2>
          <dl className="flex flex-col divide-y divide-line">
            <Fila label="Ventas sin ITBIS">+ {formatRD(r.ganancia.ventasSinItbis)}</Fila>
            <Fila label="Costo de lo vendido">
              {SIGNO_MENOS} {formatRD(r.ganancia.costoVendido)}
            </Fila>
            <Fila label="Gastos">
              {SIGNO_MENOS} {formatRD(r.ganancia.gastos)}
            </Fila>
            <div className="flex items-baseline justify-between gap-3 pt-2">
              <dt className="text-cuerpo font-bold">Ganancia</dt>
              <dd className="text-titulo-2 tabular">
                {formatRD(r.ganancia.ganancia, { signo: true })}
              </dd>
            </div>
          </dl>
          {r.ganancia.unidadesSinCosto > 0 && (
            <p className="text-sm text-ink-muted">
              {r.ganancia.unidadesSinCosto}{' '}
              {r.ganancia.unidadesSinCosto === 1
                ? 'unidad vendida no tiene'
                : 'unidades vendidas no tienen'}{' '}
              costo (venta libre o producto sin costo): se cuentan como si no costaran nada.
            </p>
          )}
        </section>
      )}

      {esDueno && <VentasPorVendedor rango={rango} className={tarjeta} />}

      <section aria-labelledby="titulo-dias" className={tarjeta}>
        <h2 id="titulo-dias" className="text-titulo-2">
          {esDueno ? 'Ventas y gastos por día' : 'Ventas por día'}
        </h2>
        {porDia.isError ? (
          <Aviso tipo="error">{porDia.error.message}</Aviso>
        ) : !porDia.data ? (
          <p className="text-cuerpo text-ink-muted">Cargando…</p>
        ) : (
          <>
            <GraficoVentasGastos dias={porDia.data.dias} conGastos={esDueno} />
            <details>
              <summary className="flex h-12 cursor-pointer items-center text-etiqueta font-bold">
                Ver tabla por día
              </summary>
              <table className="w-full text-sm tabular">
                <thead>
                  <tr className="text-left text-ink-muted">
                    <th className="py-1 font-semibold">Día</th>
                    <th className="py-1 text-right font-semibold">Ventas</th>
                    {esDueno && <th className="py-1 text-right font-semibold">Gastos</th>}
                  </tr>
                </thead>
                <tbody>
                  {porDia.data.dias.map((d) => (
                    <tr key={d.dia} className="border-t border-line">
                      <td className="py-1">{fechaCorta(d.dia)}</td>
                      <td className="py-1 text-right">+ {formatRD(d.ventas)}</td>
                      {esDueno && (
                        <td className="py-1 text-right">
                          {SIGNO_MENOS} {formatRD(d.gastos)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        )}
      </section>

      <section aria-labelledby="titulo-metodos" className={tarjeta}>
        <h2 id="titulo-metodos" className="text-titulo-2">
          Ventas por método de pago
        </h2>
        {r?.ventasPorMetodo.length === 0 ? (
          <p className="text-cuerpo text-ink-muted">No hay ventas en estas fechas.</p>
        ) : (
          <ul aria-label="Ventas por método de pago" className="flex flex-col gap-3">
            {r?.ventasPorMetodo.map((m) => (
              <li key={m.metodo} className="flex flex-col gap-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-cuerpo">
                    {nombreMetodo(m.metodo)}{' '}
                    <span className="text-sm text-ink-muted">
                      ({m.cantidad} {m.cantidad === 1 ? 'venta' : 'ventas'})
                    </span>
                  </span>
                  <span className="font-bold tabular">{formatRD(m.total)}</span>
                </span>
                <Barra valor={m.total} maximo={maxMetodo} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="titulo-productos" className={tarjeta}>
        <h2 id="titulo-productos" className="text-titulo-2">
          Productos más vendidos
        </h2>
        {top.data?.productos.length === 0 ? (
          <EmptyState icon={BarChart3} titulo="Sin productos vendidos en estas fechas">
            La venta libre no aparece aquí.
          </EmptyState>
        ) : (
          <ol aria-label="Productos más vendidos" className="flex flex-col gap-3">
            {top.data?.productos.map((p, i) => (
              <li key={p.productoId} className="flex flex-col gap-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-cuerpo">
                    {i + 1}. {p.nombre}
                  </span>
                  <span className="shrink-0 text-sm text-ink-muted tabular">
                    <strong className="text-cuerpo text-ink">{p.cantidad}</strong>{' '}
                    {p.cantidad === 1 ? 'unidad' : 'unidades'} · {formatRD(p.total)}
                  </span>
                </span>
                <Barra valor={p.cantidad} maximo={maxProducto} />
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
