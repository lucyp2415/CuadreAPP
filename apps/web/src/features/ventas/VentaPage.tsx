import { formatRD, numeroVenta } from '@cuadre/shared';
import { CircleCheck, Copy, MessageCircle, Plus, Printer } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { Aviso, Button, Encabezado, Input, Receipt, Sheet } from '../../components/ui';
import { useSesion } from '../auth/sesion';
import { useNegocio } from '../negocio/negocio-api';
import { compartirTicket, copiarTicket, type ResultadoCompartir } from './imagen-ticket';
import { propsTicket } from './ticket';
import { useAnularVenta, useVenta } from './ventas-api';

const claseBoton =
  'inline-flex h-12 items-center justify-center gap-2 rounded-md px-4 text-base font-bold';

function AnularSheet({ id, open, onClose }: { id: string; open: boolean; onClose: () => void }) {
  const anular = useAnularVenta(id);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);

  const cerrar = () => {
    setMotivo('');
    setError(null);
    anular.reset();
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={cerrar}
      title="Anular venta"
      footer={
        <Button
          variant="danger"
          block
          disabled={anular.isPending}
          onClick={() => {
            if (!motivo.trim()) {
              setError('Escribe por qué anulas la venta.');
              return;
            }
            anular.mutate({ motivo: motivo.trim() }, { onSuccess: cerrar });
          }}
        >
          {anular.isPending ? 'Anulando…' : 'Anular venta'}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-cuerpo">
          La venta queda en el historial como anulada y los productos vuelven al inventario.
        </p>
        <Input
          label="Motivo"
          value={motivo}
          maxLength={160}
          error={error ?? undefined}
          placeholder="Ej.: el cliente devolvió el producto"
          onChange={(e) => {
            setMotivo(e.target.value);
            setError(null);
          }}
        />
        {anular.isError && <Aviso tipo="error">{anular.error.message}</Aviso>}
      </div>
    </Sheet>
  );
}

/**
 * Pantalla 5 (sección 6): venta completada, y también el detalle de una venta desde
 * Movimientos (con la anulación para el dueño).
 */
export function VentaPage() {
  const { id = '' } = useParams();
  const nueva = (useLocation().state as { nueva?: boolean } | null)?.nueva === true;
  const esDueno = useSesion((s) => s.usuario?.rol === 'DUENO');
  const venta = useVenta(id);
  const negocio = useNegocio().data;
  const [anulando, setAnulando] = useState(false);
  const [compartiendo, setCompartiendo] = useState(false);
  const [compartido, setCompartido] = useState<ResultadoCompartir | 'error' | null>(null);
  const [copia, setCopia] = useState<'copiando' | 'copiada' | 'error' | null>(null);

  if (venta.isError) {
    return (
      <div className="flex flex-col gap-4">
        <Encabezado titulo="Venta" volverA="/movimientos" volverLabel="Volver a Movimientos" />
        <Aviso tipo="error">{venta.error.message}</Aviso>
      </div>
    );
  }
  if (!venta.data || !negocio) {
    return <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando venta…</p>;
  }

  const v = venta.data;
  const anulada = v.estado === 'ANULADA';
  const especiales = v.items.filter((i) => i.precioLista !== null);

  return (
    <div className="flex flex-col gap-5">
      {nueva ? (
        <header className="flex flex-col items-center gap-2 pt-2 text-center" aria-live="polite">
          <CircleCheck size={48} strokeWidth={1.75} aria-hidden className="text-brand" />
          <h1 className="text-titulo-1">¡Venta registrada!</h1>
        </header>
      ) : (
        <Encabezado
          titulo={`Venta ${numeroVenta(v.numero)}`}
          volverA="/movimientos"
          volverLabel="Volver a Movimientos"
        />
      )}

      {anulada && v.motivoAnulacion && (
        <Aviso tipo="error">Anulada. Motivo: {v.motivoAnulacion}</Aviso>
      )}

      <div className="imprimible flex justify-center">
        <Receipt {...propsTicket(v, negocio)} />
      </div>

      {especiales.length > 0 && (
        <section
          aria-label="Precios especiales"
          className="mx-auto flex w-full max-w-xs flex-col gap-1 rounded-md bg-brand-soft p-3 text-sm text-brand-ink print:hidden"
        >
          <h2 className="text-etiqueta">Precio especial en esta venta</h2>
          <ul className="flex flex-col gap-1">
            {especiales.map((i) => (
              <li key={i.id} className="tabular">
                {i.nombre}: {formatRD(i.precioUnit)} c/u (normal {formatRD(i.precioLista ?? 0)})
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mx-auto flex w-full max-w-xs flex-col gap-3 print:hidden">
        <Button
          disabled={compartiendo}
          onClick={() => {
            setCompartiendo(true);
            setCompartido(null);
            setCopia(null);
            compartirTicket(propsTicket(v, negocio))
              .then(setCompartido)
              .catch(() => {
                setCompartido('error');
              })
              .finally(() => {
                setCompartiendo(false);
              });
          }}
        >
          <MessageCircle size={20} strokeWidth={1.75} aria-hidden />
          {compartiendo ? 'Preparando la imagen…' : 'Compartir por WhatsApp'}
        </Button>
        <Button
          variant="secondary"
          disabled={copia === 'copiando'}
          onClick={() => {
            setCopia('copiando');
            setCompartido(null);
            copiarTicket(propsTicket(v, negocio))
              .then(() => {
                setCopia('copiada');
              })
              .catch(() => {
                setCopia('error');
              });
          }}
        >
          <Copy size={20} strokeWidth={1.75} aria-hidden />
          {copia === 'copiando' ? 'Copiando…' : 'Copiar imagen del ticket'}
        </Button>
        <div aria-live="polite">
          {copia === 'copiada' && (
            <Aviso tipo="exito">
              Imagen copiada. Abre el chat en WhatsApp y pégala con Ctrl+V (en el celular, deja el
              dedo en el cuadro de mensaje y toca Pegar).
            </Aviso>
          )}
          {copia === 'error' && (
            <Aviso tipo="error">
              Este navegador no dejó copiar la imagen. Usa «Compartir por WhatsApp».
            </Aviso>
          )}
          {compartido === 'copiado' && (
            <Aviso tipo="exito">
              Copiamos la imagen del ticket (y la descargamos). Abre el chat en WhatsApp y pégala
              con Ctrl+V.
            </Aviso>
          )}
          {compartido === 'descargado' && (
            <Aviso tipo="exito">
              Descargamos la imagen del ticket. Adjúntala en el chat de WhatsApp.
            </Aviso>
          )}
          {compartido === 'error' && (
            <Aviso tipo="error">No pudimos crear la imagen del ticket. Intenta de nuevo.</Aviso>
          )}
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            window.print();
          }}
        >
          <Printer size={20} strokeWidth={1.75} aria-hidden />
          Imprimir
        </Button>
        <Link
          to="/vender"
          className={`${claseBoton} border border-line-strong text-ink hover:bg-surface-sunken`}
        >
          <Plus size={20} strokeWidth={1.75} aria-hidden />
          Nueva venta
        </Link>
        {esDueno && !anulada && (
          <Button
            variant="danger"
            onClick={() => {
              setAnulando(true);
            }}
          >
            Anular venta
          </Button>
        )}
      </div>

      {esDueno && (
        <AnularSheet
          id={v.id}
          open={anulando}
          onClose={() => {
            setAnulando(false);
          }}
        />
      )}
    </div>
  );
}
