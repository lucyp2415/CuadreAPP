import { type CajaConResumen, formatRD, type NegocioDatos, resultadoCuadre } from '@cuadre/shared';
import { CuadreSimbolo } from '../../components/ui/CuadreSimbolo';
import { cn } from '../../lib/cn';
import { formatFechaHora } from '../../lib/fechas';
import { nombreMetodo } from '../ventas/ticket';

const RESULTADO = { CUADRADA: 'CUADRADA', SOBRANTE: 'SOBRANTE', FALTANTE: 'FALTANTE' } as const;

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
    <div className={cn('flex justify-between gap-3', fuerte && 'font-bold')}>
      <span>{izquierda}</span>
      <span className="tabular whitespace-nowrap">{derecha}</span>
    </div>
  );
}

const separador = 'my-3 border-t border-dashed border-line-strong';

const ventas = (n: number) => `${String(n)} ${n === 1 ? 'venta' : 'ventas'}`;

/**
 * Recibo del cierre de caja (el turno): quién abrió y cerró, lo vendido por método y el cuadre
 * del efectivo. Tipografía mono como el ticket; se imprime con `window.print()` dentro de
 * `.imprimible`. Con la caja abierta sirve de corte previo (sin contado ni diferencia).
 */
export function ReciboCierre({
  caja,
  negocio,
  className,
}: {
  caja: CajaConResumen;
  negocio: Pick<NegocioDatos, 'nombre' | 'rnc'>;
  className?: string;
}) {
  const r = caja.resumen;
  const cerrada = caja.estado === 'CERRADA';
  const diferencia = caja.diferencia ?? 0;
  return (
    <article
      aria-label="Recibo de cierre de caja"
      className={cn(
        'w-full max-w-xs rounded-md border border-line bg-surface-raised p-4 font-mono text-sm text-ink shadow-card',
        className,
      )}
    >
      <header className="flex flex-col items-center gap-1 text-center">
        <CuadreSimbolo variant="mono" size={28} />
        <p className="text-cuerpo font-bold">{negocio.nombre}</p>
        {negocio.rnc && <p>RNC {negocio.rnc}</p>}
        <p className="mt-1 font-bold">{cerrada ? 'CIERRE DE CAJA' : 'CORTE DE CAJA (ABIERTA)'}</p>
      </header>

      <div className={separador} />
      <p>Abrió: {caja.abiertaPor.nombre}</p>
      <p>{formatFechaHora(new Date(caja.abiertaEn))}</p>
      {cerrada && caja.cerradaEn && (
        <>
          <p className="mt-1">Cerró: {caja.cerradaPor?.nombre ?? '—'}</p>
          <p>{formatFechaHora(new Date(caja.cerradaEn))}</p>
        </>
      )}

      <div className={separador} />
      <p className="font-bold">Vendido por método</p>
      {r.ventas.length === 0 ? (
        <p>Sin ventas</p>
      ) : (
        r.ventas.map((v) => (
          <Linea
            key={v.metodo}
            izquierda={`${nombreMetodo(v.metodo)} (${String(v.cantidad)})`}
            derecha={formatRD(v.total)}
          />
        ))
      )}
      <Linea
        izquierda={`Total vendido (${ventas(r.cantidadVentas)})`}
        derecha={formatRD(r.totalVentas)}
        fuerte
      />
      {/* Una venta combinada cuenta en cada uno de sus métodos. */}
      {r.ventas.reduce((n, v) => n + v.cantidad, 0) > r.cantidadVentas && (
        <p className="mt-1 text-ink-muted">Un pago combinado suma su parte a cada método.</p>
      )}

      <div className={separador} />
      <p className="font-bold">Efectivo en caja</p>
      <Linea izquierda="Monto inicial" derecha={formatRD(r.montoInicial)} />
      <Linea izquierda="Ventas en efectivo" derecha={formatRD(r.ventasEfectivo, { signo: true })} />
      <Linea izquierda="Abonos en efectivo" derecha={formatRD(r.abonosEfectivo, { signo: true })} />
      <Linea izquierda="Gastos en efectivo" derecha={formatRD(-r.gastosEfectivo)} />
      <Linea
        izquierda="Esperado"
        derecha={formatRD(caja.efectivoEsperado ?? r.efectivoEsperado)}
        fuerte
      />
      {cerrada && (
        <>
          <Linea izquierda="Contado" derecha={formatRD(caja.efectivoContado ?? 0)} />
          <Linea
            izquierda={`Diferencia (${RESULTADO[resultadoCuadre(diferencia)]})`}
            derecha={formatRD(diferencia, { signo: true })}
            fuerte
          />
        </>
      )}

      <div className={separador} />
      <p className="mt-6 border-t border-ink pt-1 text-center">Firma de quien cierra</p>
      <p className="mt-3 text-center">Hecho con Cuadre</p>
    </article>
  );
}
