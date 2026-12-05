import { type CajaConResumen, formatRD, resultadoCuadre, type ResumenCaja } from '@cuadre/shared';
import { History, LockKeyhole, Printer, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import {
  Amount,
  type AmountTipo,
  Aviso,
  Button,
  Encabezado,
  MoneyInput,
  Sheet,
} from '../../components/ui';
import { formatFechaHora } from '../../lib/fechas';
import { useNegocio } from '../negocio/negocio-api';
import { nombreMetodo } from '../ventas/ticket';
import { useAbrirCaja, useCajaActual, useCerrarCaja } from './caja-api';
import { EtiquetaCuadre, MontoDiferencia } from './Diferencia';
import { ReciboCierre } from './ReciboCierre';

function Fila({ label, cents, tipo }: { label: string; cents: number; tipo?: AmountTipo }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-cuerpo">{label}</dt>
      <dd>
        <Amount cents={cents} tipo={tipo} />
      </dd>
    </div>
  );
}

const ventas = (n: number) => `${String(n)} ${n === 1 ? 'venta' : 'ventas'}`;

/** Lo vendido en el turno por método (efectivo, tarjeta, transferencia, fiado) y el total. */
export function VendidoPorMetodo({ resumen }: { resumen: ResumenCaja }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-titulo-2">Vendido en este turno</h2>
      {resumen.ventas.length === 0 ? (
        <p className="py-2 text-cuerpo text-ink-muted">Todavía no hay ventas en este turno.</p>
      ) : (
        <dl aria-label="Vendido por método" className="flex flex-col divide-y divide-line">
          {resumen.ventas.map((v) => (
            <div key={v.metodo} className="flex items-baseline justify-between gap-3 py-2">
              <dt className="text-cuerpo">
                {nombreMetodo(v.metodo)}{' '}
                <span className="text-sm text-ink-muted">({ventas(v.cantidad)})</span>
              </dt>
              <dd>
                <Amount cents={v.total} tipo="ingreso" />
              </dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-3 pt-3">
            <dt className="text-cuerpo font-bold">
              Total vendido{' '}
              <span className="text-sm font-normal text-ink-muted">
                ({ventas(resumen.cantidadVentas)})
              </span>
            </dt>
            <dd>
              <Amount cents={resumen.totalVentas} tipo="ingreso" />
            </dd>
          </div>
        </dl>
      )}
      {resumen.ventas.reduce((n, v) => n + v.cantidad, 0) > resumen.cantidadVentas && (
        <p className="text-sm text-ink-muted">Los pagos combinados suman su parte a cada método.</p>
      )}
    </div>
  );
}

/** Desglose del efectivo: inicial + ventas + abonos − gastos = esperado. */
function DesgloseEfectivo({ resumen }: { resumen: ResumenCaja }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-titulo-2">Efectivo en caja</h2>
      <dl className="flex flex-col divide-y divide-line">
        <Fila label="Monto inicial" cents={resumen.montoInicial} />
        <Fila label="Ventas en efectivo" cents={resumen.ventasEfectivo} tipo="ingreso" />
        <Fila label="Abonos en efectivo" cents={resumen.abonosEfectivo} tipo="ingreso" />
        <Fila label="Gastos en efectivo" cents={resumen.gastosEfectivo} tipo="gasto" />
        <div className="flex items-baseline justify-between gap-3 pt-3">
          <dt className="text-cuerpo font-bold">Efectivo esperado</dt>
          <dd>
            <Amount cents={resumen.efectivoEsperado} />
          </dd>
        </div>
      </dl>
      <p className="text-sm text-ink-muted">Tarjeta, transferencia y fiado no entran en la caja.</p>
    </div>
  );
}

const tarjeta =
  'flex flex-col gap-3 rounded-lg border border-line bg-surface-raised p-4 shadow-card';

export function AbrirCaja() {
  const abrir = useAbrirCaja();
  const [monto, setMonto] = useState(0);
  return (
    <section aria-labelledby="titulo-abrir" className={`${tarjeta} gap-4`}>
      <div className="flex items-center gap-3">
        <LockKeyhole size={24} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
        <div>
          <h2 id="titulo-abrir" className="text-titulo-2">
            La caja está cerrada
          </h2>
          <p className="text-sm text-ink-muted">
            Ábrela al empezar el turno con el efectivo que hay para la devuelta.
          </p>
        </div>
      </div>
      <MoneyInput label="Efectivo inicial" value={monto} onChange={setMonto} />
      {abrir.isError && <Aviso tipo="error">{abrir.error.message}</Aviso>}
      <Button
        disabled={abrir.isPending}
        onClick={() => {
          abrir.mutate({ montoInicial: monto });
        }}
      >
        <Wallet size={20} strokeWidth={1.75} aria-hidden />
        {abrir.isPending ? 'Abriendo…' : `Abrir caja con ${formatRD(monto)}`}
      </Button>
    </section>
  );
}

function CerrarCajaSheet({
  caja,
  open,
  onClose,
  onCerrada,
}: {
  caja: CajaConResumen;
  open: boolean;
  onClose: () => void;
  onCerrada: (caja: CajaConResumen) => void;
}) {
  const cerrar = useCerrarCaja();
  const [contado, setContado] = useState(0);
  const [escrito, setEscrito] = useState(false);
  const esperado = caja.resumen.efectivoEsperado;
  const diferencia = contado - esperado;

  return (
    <Sheet
      open={open}
      onClose={() => {
        cerrar.reset();
        onClose();
      }}
      title="Cerrar caja"
      footer={
        <Button
          variant="cobrar"
          block
          disabled={!escrito || cerrar.isPending}
          onClick={() => {
            cerrar.mutate({ efectivoContado: contado }, { onSuccess: onCerrada });
          }}
        >
          {cerrar.isPending ? 'Cerrando…' : `Cerrar con ${formatRD(contado)}`}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <VendidoPorMetodo resumen={caja.resumen} />
        <p className="border-t border-line pt-4 text-cuerpo">
          Cuenta el efectivo de la caja y escribe cuánto hay. Debe haber{' '}
          <strong className="tabular">{formatRD(esperado)}</strong>.
        </p>
        <MoneyInput
          label="Efectivo contado"
          value={contado}
          onChange={(c) => {
            setContado(c);
            setEscrito(true);
          }}
        />
        {escrito && (
          <p aria-live="polite" className="flex items-center justify-between gap-3">
            <EtiquetaCuadre diferencia={diferencia} />
            <MontoDiferencia diferencia={diferencia} />
          </p>
        )}
        {cerrar.isError && <Aviso tipo="error">{cerrar.error.message}</Aviso>}
      </div>
    </Sheet>
  );
}

const TITULO_RESULTADO = {
  CUADRADA: 'La caja cuadró',
  SOBRANTE: 'Sobra efectivo',
  FALTANTE: 'Falta efectivo',
} as const;

/** Recibo de cierre listo para imprimir, con su botón. Lo usan el resultado y `/caja/:id`. */
export function ReciboImprimible({ caja }: { caja: CajaConResumen }) {
  const negocio = useNegocio().data;
  if (!negocio) return null;
  return (
    <>
      <div className="imprimible flex justify-center">
        <ReciboCierre caja={caja} negocio={negocio} />
      </div>
      <Button
        variant="secondary"
        className="mx-auto w-full max-w-xs print:hidden"
        onClick={() => {
          window.print();
        }}
      >
        <Printer size={20} strokeWidth={1.75} aria-hidden />
        Imprimir recibo de cierre
      </Button>
    </>
  );
}

function ResultadoCierre({ caja, onListo }: { caja: CajaConResumen; onListo: () => void }) {
  const diferencia = caja.diferencia ?? 0;
  const resultado = resultadoCuadre(diferencia);
  return (
    <div className="flex flex-col gap-5">
      <section
        aria-label="Resultado del cuadre"
        aria-live="polite"
        className="flex flex-col items-center gap-2 rounded-lg border border-line bg-surface-raised px-4 py-6 text-center shadow-card print:hidden"
      >
        <EtiquetaCuadre diferencia={diferencia} />
        <h2 className="text-titulo-1">{TITULO_RESULTADO[resultado]}</h2>
        <MontoDiferencia diferencia={diferencia} size="xl" />
        <p className="text-sm text-ink-muted">
          Contaste{' '}
          <span className="whitespace-nowrap tabular">{formatRD(caja.efectivoContado ?? 0)}</span> ·
          se esperaba{' '}
          <span className="whitespace-nowrap tabular">{formatRD(caja.efectivoEsperado ?? 0)}</span>
        </p>
      </section>
      <ReciboImprimible caja={caja} />
      <Button className="print:hidden" onClick={onListo}>
        Listo
      </Button>
    </div>
  );
}

/** Pantalla 10 (sección 6): abrir caja, resumen del turno en vivo y cierre con recibo. */
export function CajaPage() {
  const actual = useCajaActual();
  // Desde Inicio, "Cerrar caja" llega con la hoja de cierre abierta.
  const location = useLocation();
  const [cerrando, setCerrando] = useState(
    (location.state as { cerrar?: boolean } | null)?.cerrar === true,
  );
  const [cerrada, setCerrada] = useState<CajaConResumen | null>(null);

  const historial = (
    <Link
      to="/caja/historial"
      className="inline-flex h-12 items-center justify-center gap-2 rounded-md px-4 text-base font-bold text-ink hover:bg-surface-sunken print:hidden"
    >
      <History size={20} strokeWidth={1.75} aria-hidden />
      Cajas anteriores
    </Link>
  );

  let contenido;
  if (cerrada) {
    contenido = (
      <ResultadoCierre
        caja={cerrada}
        onListo={() => {
          setCerrada(null);
        }}
      />
    );
  } else if (actual.isError) {
    contenido = <Aviso tipo="error">{actual.error.message}</Aviso>;
  } else if (!actual.data) {
    contenido = <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando caja…</p>;
  } else if (!actual.data.caja) {
    contenido = <AbrirCaja />;
  } else {
    const caja = actual.data.caja;
    contenido = (
      <>
        <p className="text-sm text-ink-muted">
          Abierta por {caja.abiertaPor.nombre} · {formatFechaHora(new Date(caja.abiertaEn))}
        </p>
        <section aria-label="Vendido en este turno" className={tarjeta}>
          <VendidoPorMetodo resumen={caja.resumen} />
        </section>
        <section aria-label="Caja abierta" className={tarjeta}>
          <DesgloseEfectivo resumen={caja.resumen} />
        </section>
        <Button
          onClick={() => {
            setCerrando(true);
          }}
        >
          Cerrar caja
        </Button>
        {cerrando && (
          <CerrarCajaSheet
            caja={caja}
            open
            onClose={() => {
              setCerrando(false);
            }}
            onCerrada={(c) => {
              setCerrando(false);
              setCerrada(c);
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <Encabezado titulo="Caja" volverA="/mas" volverLabel="Volver a Más" />
      {contenido}
      {historial}
    </div>
  );
}
