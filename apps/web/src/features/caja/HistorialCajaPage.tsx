import { formatRD } from '@cuadre/shared';
import { History, Receipt } from 'lucide-react';
import { Link } from 'react-router';
import { Aviso, Button, EmptyState, Encabezado } from '../../components/ui';
import { formatFechaHora } from '../../lib/fechas';
import { useHistorialCaja } from './caja-api';
import { EtiquetaCuadre, MontoDiferencia } from './Diferencia';

/** Cajas cerradas: cuándo, quién, esperado, contado y diferencia. */
export function HistorialCajaPage() {
  const historial = useHistorialCaja();
  const cajas = historial.data?.pages.flatMap((p) => p.cajas) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Encabezado titulo="Cajas anteriores" volverA="/caja" volverLabel="Volver a Caja" />

      {historial.isError ? (
        <Aviso tipo="error">{historial.error.message}</Aviso>
      ) : historial.isPending ? (
        <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando cajas…</p>
      ) : cajas.length === 0 ? (
        <EmptyState icon={History} titulo="Todavía no has cerrado ninguna caja">
          Cuando cierres la caja, el cuadre queda guardado aquí.
        </EmptyState>
      ) : (
        <ul
          aria-label="Cajas cerradas"
          className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised shadow-card"
        >
          {cajas.map((c) => (
            <li key={c.id} className="flex flex-col gap-2 px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <span className="flex flex-col">
                  <span className="text-cuerpo font-semibold">
                    {c.cerradaEn ? formatFechaHora(new Date(c.cerradaEn)) : '—'}
                  </span>
                  <span className="text-sm text-ink-muted">
                    Cerró {c.cerradaPor?.nombre ?? '—'} · abrió {c.abiertaPor.nombre}
                  </span>
                </span>
                <EtiquetaCuadre diferencia={c.diferencia ?? 0} />
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-ink-muted tabular">
                  Esperado{' '}
                  <span className="whitespace-nowrap">{formatRD(c.efectivoEsperado ?? 0)}</span> ·
                  contado{' '}
                  <span className="whitespace-nowrap">{formatRD(c.efectivoContado ?? 0)}</span>
                </span>
                <MontoDiferencia diferencia={c.diferencia ?? 0} />
              </div>
              <Link
                to={`/caja/${c.id}`}
                aria-label={`Ver recibo del cierre ${c.cerradaEn ? formatFechaHora(new Date(c.cerradaEn)) : ''}`}
                className="inline-flex h-12 items-center gap-2 self-start rounded-md px-2 text-base font-bold text-ink hover:bg-surface-sunken"
              >
                <Receipt size={20} strokeWidth={1.75} aria-hidden />
                Ver recibo
              </Link>
            </li>
          ))}
        </ul>
      )}

      {historial.hasNextPage && (
        <Button
          variant="secondary"
          disabled={historial.isFetchingNextPage}
          onClick={() => {
            void historial.fetchNextPage();
          }}
        >
          {historial.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
        </Button>
      )}
    </div>
  );
}
