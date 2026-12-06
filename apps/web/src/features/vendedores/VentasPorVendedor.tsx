import { formatPorcentaje, formatRD, type RangoReporte } from '@cuadre/shared';
import { Link } from 'react-router';
import { Aviso } from '../../components/ui';
import { TablaRangos } from './RangosComisionPage';
import { useReporteVendedores } from './vendedores-api';

/**
 * Reportes → lo vendido por cada vendedor en el rango y su comisión (solo el dueño). La
 * comisión de cada venta se guardó con el porcentaje que había al venderla.
 */
export function VentasPorVendedor({
  rango,
  className,
}: {
  rango: RangoReporte;
  className: string;
}) {
  const reporte = useReporteVendedores(rango);
  const datos = reporte.data;
  const maximo = Math.max(0, ...(datos?.vendedores.map((v) => v.totalVendido) ?? []));

  return (
    <section aria-labelledby="titulo-vendedores" className={className}>
      <h2 id="titulo-vendedores" className="text-titulo-2">
        Ventas por vendedor
      </h2>
      {reporte.isError ? (
        <Aviso tipo="error">{reporte.error.message}</Aviso>
      ) : !datos ? (
        <p className="text-cuerpo text-ink-muted">Cargando…</p>
      ) : datos.vendedores.length === 0 ? (
        <p className="text-cuerpo text-ink-muted">
          No tienes vendedores.{' '}
          <Link to="/ajustes/vendedores" className="font-semibold text-brand-ink underline">
            Agrégalos en Ajustes
          </Link>{' '}
          para saber cuánto vende cada uno y calcular su comisión.
        </p>
      ) : (
        <>
          <ul aria-label="Ventas por vendedor" className="flex flex-col gap-4">
            {datos.vendedores.map((v) => (
              <li key={v.vendedorId ?? 'sin-vendedor'} className="flex flex-col gap-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 text-cuerpo">
                    <span className="font-semibold">{v.nombre}</span>
                    {!v.activo && (
                      <span className="text-sm text-ink-muted"> (desactivado)</span>
                    )}{' '}
                    <span className="text-sm text-ink-muted">
                      ({v.cantidadVentas} {v.cantidadVentas === 1 ? 'venta' : 'ventas'})
                    </span>
                  </span>
                  <span className="shrink-0 font-bold tabular">{formatRD(v.totalVendido)}</span>
                </span>
                <span aria-hidden className="block h-2 w-full rounded-full bg-surface-sunken">
                  <span
                    className="block h-2 rounded-full bg-brand"
                    style={{
                      width: `${String(maximo > 0 && v.totalVendido > 0 ? Math.max(2, (v.totalVendido / maximo) * 100) : 0)}%`,
                    }}
                  />
                </span>
                <span className="flex items-baseline justify-between gap-3 text-sm text-ink-muted tabular">
                  <span>
                    {v.vendedorId === null || datos.modo !== 'RANGOS'
                      ? 'Sin comisión'
                      : `Comisión (rango del ${formatPorcentaje(v.comisionPct ?? 0)})`}
                  </span>
                  {v.vendedorId !== null && datos.modo === 'RANGOS' && (
                    <span className="text-cuerpo font-semibold text-ink">
                      {formatRD(v.comision)}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <dl className="flex flex-col gap-1 border-t border-line pt-3">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-cuerpo">Total vendido</dt>
              <dd className="font-bold tabular">{formatRD(datos.totales.totalVendido)}</dd>
            </div>
            {datos.modo === 'RANGOS' && (
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-cuerpo font-bold">Total de comisiones</dt>
                <dd className="text-titulo-2 tabular">{formatRD(datos.totales.comision)}</dd>
              </div>
            )}
          </dl>
          {datos.modo === 'RANGOS' ? (
            <div className="flex flex-col gap-2 text-sm text-ink-muted">
              <p>
                Comisión por rangos: lo vendido en este período escoge el rango y su % se aplica a
                todo lo vendido. Para pagar el mes, elige «Este mes» o «Mes pasado». Las ventas
                anuladas no cuentan.{' '}
                <Link to="/ajustes/comisiones" className="font-semibold text-brand-ink underline">
                  Cambiar los rangos
                </Link>
              </p>
              <TablaRangos rangos={datos.rangos} />
            </div>
          ) : (
            <p className="text-sm text-ink-muted">
              Todavía no tienes rangos de comisión, así que aquí solo ves lo vendido. Las ventas
              anuladas no cuentan.{' '}
              <Link to="/ajustes/comisiones" className="font-semibold text-brand-ink underline">
                Poner los rangos de comisión
              </Link>
            </p>
          )}
        </>
      )}
    </section>
  );
}
