import {
  enlaceWhatsAppA,
  formatCumpleanos,
  formatRD,
  formatTelefono,
  type MetodoDinero,
  mensajeRecordatorio,
  type MovimientoCuenta,
  nombreCliente,
  numeroVenta,
  SIGNO_MENOS,
} from '@cuadre/shared';
import { HandCoins, MessageCircle, Pencil, UserX } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useParams } from 'react-router';
import {
  Amount,
  Aviso,
  Badge,
  Button,
  Dialogo,
  Encabezado,
  Input,
  MoneyInput,
  Opciones,
  Sheet,
} from '../../components/ui';
import { formatFechaHora } from '../../lib/fechas';
import { cn } from '../../lib/cn';
import { OPCIONES_METODO_DINERO } from '../../lib/metodos';
import { useSesion } from '../auth/sesion';
import { useNegocio } from '../negocio/negocio-api';
import { nombreMetodo } from '../ventas/ticket';
import {
  useAbonar,
  useActualizarCliente,
  useAnularAbono,
  useDesactivarCliente,
  useEstadoCuenta,
} from './clientes-api';
import { ClienteFormSheet } from './ClienteFormSheet';

function AbonoSheet({
  clienteId,
  nombre,
  saldo,
  open,
  onClose,
  onAbonado,
}: {
  clienteId: string;
  nombre: string;
  saldo: number;
  open: boolean;
  onClose: () => void;
  onAbonado: (mensaje: string) => void;
}) {
  const abonar = useAbonar();
  const [monto, setMonto] = useState(0);
  const { register, control, reset } = useForm<{ metodo: MetodoDinero }>({
    defaultValues: { metodo: 'EFECTIVO' },
  });
  const metodo = useWatch({ control, name: 'metodo' });
  const pasa = monto > saldo;

  const cerrar = () => {
    setMonto(0);
    reset();
    abonar.reset();
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={cerrar}
      title={`Abono de ${nombre}`}
      footer={
        <Button
          block
          disabled={monto <= 0 || pasa || abonar.isPending}
          onClick={() => {
            abonar.mutate(
              { clienteId, monto, metodoPago: metodo },
              {
                onSuccess: (r) => {
                  cerrar();
                  onAbonado(
                    r.saldo > 0
                      ? `Abono de ${formatRD(monto)} registrado. Ahora debe ${formatRD(r.saldo)}.`
                      : `Abono de ${formatRD(monto)} registrado. ${nombre} quedó al día.`,
                  );
                },
              },
            );
          }}
        >
          {abonar.isPending ? 'Registrando…' : `Registrar abono ${formatRD(monto)}`}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-cuerpo">
          Debe <strong className="tabular">{formatRD(saldo)}</strong>.
        </p>
        <Button
          variant="secondary"
          onClick={() => {
            setMonto(saldo);
          }}
        >
          Paga todo ({formatRD(saldo)})
        </Button>
        <MoneyInput label="Monto del abono" value={monto} onChange={setMonto} />
        {pasa && (
          <p role="alert" className="text-sm font-semibold text-danger-ink">
            El abono no puede ser mayor que lo que debe.
          </p>
        )}
        <Opciones
          legend="¿Cómo pagó?"
          opciones={OPCIONES_METODO_DINERO}
          registro={register('metodo')}
          columnas={2}
        />
        {abonar.isError && <Aviso tipo="error">{abonar.error.message}</Aviso>}
      </div>
    </Sheet>
  );
}

function AnularAbonoSheet({
  abono,
  onClose,
  onAnulado,
}: {
  abono: { id: string; monto: number } | null;
  onClose: () => void;
  onAnulado: (mensaje: string) => void;
}) {
  const anular = useAnularAbono();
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
      open={abono !== null}
      onClose={cerrar}
      title="Anular abono"
      footer={
        <Button
          variant="danger"
          block
          disabled={anular.isPending}
          onClick={() => {
            if (!abono) return;
            if (!motivo.trim()) {
              setError('Escribe por qué anulas el abono.');
              return;
            }
            anular.mutate(
              { id: abono.id, motivo: motivo.trim() },
              {
                onSuccess: (r) => {
                  cerrar();
                  onAnulado(
                    `Anulamos el abono de ${formatRD(abono.monto)}. Ahora debe ${formatRD(r.saldo)}.`,
                  );
                },
              },
            );
          }}
        >
          {anular.isPending ? 'Anulando…' : `Anular abono de ${formatRD(abono?.monto ?? 0)}`}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-cuerpo">
          El abono queda en el estado de cuenta como anulado y el monto vuelve a la deuda. Si fue en
          efectivo con la caja abierta, deja de contarse en la caja.
        </p>
        <Input
          label="Motivo"
          value={motivo}
          maxLength={160}
          error={error ?? undefined}
          placeholder="Ej.: se registró dos veces"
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

function FilaMovimiento({ m, onAnular }: { m: MovimientoCuenta; onAnular?: () => void }) {
  const anulada = m.tipo === 'FIADO' ? m.estado === 'ANULADA' : m.anulado;
  const contenido = (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-cuerpo font-semibold">
          {m.tipo === 'FIADO'
            ? `Fiado · Venta ${numeroVenta(m.numero)}`
            : `Abono · ${nombreMetodo(m.metodoPago)}`}
        </span>
        <span className="text-sm text-ink-muted tabular">
          {formatFechaHora(new Date(m.fecha))} · Saldo {formatRD(m.saldo)}
        </span>
        {m.tipo === 'ABONO' && m.motivoAnulacion && (
          <span className="text-sm text-ink-muted">Motivo: {m.motivoAnulacion}</span>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {/* El fiado sube la deuda (+) y el abono la baja (−): con signo, no solo con color. */}
        <span
          className={cn(
            'text-cuerpo font-extrabold whitespace-nowrap tabular',
            anulada && 'text-ink-muted line-through',
          )}
        >
          {m.tipo === 'FIADO' ? '+' : SIGNO_MENOS} {formatRD(m.monto)}
        </span>
        {anulada && <Badge variant="vencido">{m.tipo === 'FIADO' ? 'Anulada' : 'Anulado'}</Badge>}
      </span>
    </>
  );
  return (
    <li className="border-b border-line">
      {m.tipo === 'FIADO' ? (
        <Link
          to={`/ventas/${m.id}`}
          className="flex min-h-16 items-center gap-3 py-3 hover:bg-surface-sunken"
        >
          {contenido}
        </Link>
      ) : (
        <div className="flex min-h-16 items-center gap-3 py-3">
          {contenido}
          {onAnular && (
            <button
              type="button"
              aria-label={`Anular abono de ${formatRD(m.monto)}`}
              onClick={onAnular}
              className="flex h-12 shrink-0 items-center rounded-md border border-line-strong px-3 text-sm font-bold text-danger-ink hover:bg-surface-sunken"
            >
              Anular
            </button>
          )}
        </div>
      )}
    </li>
  );
}
/** Estado de cuenta del cliente: saldo, abono, recordatorio por WhatsApp y movimientos. */
export function ClientePage() {
  const { id = '' } = useParams();
  const esDueno = useSesion((s) => s.usuario?.rol === 'DUENO');
  const negocio = useNegocio().data;
  const usaFiado = negocio?.usaFiado !== false;
  const estado = useEstadoCuenta(id);
  const desactivar = useDesactivarCliente(id);
  const activar = useActualizarCliente(id);
  const [abonando, setAbonando] = useState(false);
  const [editando, setEditando] = useState(false);
  const [desactivando, setDesactivando] = useState(false);
  const [anulando, setAnulando] = useState<{ id: string; monto: number } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (estado.isError) {
    return (
      <div className="flex flex-col gap-4">
        <Encabezado titulo="Cliente" volverA="/clientes" volverLabel="Volver a Clientes" />
        <Aviso tipo="error">{estado.error.message}</Aviso>
      </div>
    );
  }
  if (!estado.data) {
    return <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando cliente…</p>;
  }

  const { cliente, saldo, fiado, abonado, movimientos } = estado.data;
  const recordatorio =
    cliente.telefono && saldo > 0 && negocio
      ? enlaceWhatsAppA(
          cliente.telefono,
          mensajeRecordatorio(
            cliente.nombre.split(' ')[0] ?? cliente.nombre,
            negocio.nombre,
            formatRD(saldo),
          ),
        )
      : null;

  return (
    <div className="flex flex-col gap-5">
      <Encabezado
        titulo={nombreCliente(cliente)}
        volverA="/clientes"
        volverLabel="Volver a Clientes"
        accion={
          esDueno ? (
            <button
              type="button"
              aria-label="Editar cliente"
              onClick={() => {
                setEditando(true);
              }}
              className="flex h-12 w-12 items-center justify-center rounded-md text-ink hover:bg-surface-sunken"
            >
              <Pencil size={22} strokeWidth={1.75} aria-hidden />
            </button>
          ) : undefined
        }
      />

      <div aria-live="polite">{aviso && <Aviso tipo="exito">{aviso}</Aviso>}</div>

      {!cliente.activo && (
        <div className="flex flex-col gap-3 rounded-md border border-line-strong bg-surface-sunken p-4">
          <p className="flex items-center gap-2 text-cuerpo font-semibold">
            <Badge variant="neutral">Desactivado</Badge>
            {usaFiado ? 'No aparece para fiarle.' : 'No aparece al vender.'}
          </p>
          {esDueno && (
            <Button
              variant="secondary"
              disabled={activar.isPending}
              onClick={() => {
                activar.mutate(
                  { activo: true },
                  {
                    onSuccess: () => {
                      setAviso(`Activamos a ${cliente.nombre} de nuevo.`);
                    },
                  },
                );
              }}
            >
              Activar de nuevo
            </Button>
          )}
          {activar.isError && <Aviso tipo="error">{activar.error.message}</Aviso>}
        </div>
      )}

      {usaFiado && (
        <section
          aria-label="Saldo"
          className="flex flex-col gap-3 rounded-lg border border-line bg-surface-raised p-4 shadow-card"
        >
          <span className="text-etiqueta">
            {saldo > 0 ? 'Debe' : saldo < 0 ? 'Saldo a favor' : 'Al día: no debe nada'}
          </span>
          <Amount cents={Math.abs(saldo)} size="xl" />
          <dl className="grid grid-cols-2 gap-2 text-sm text-ink-muted">
            <div>
              <dt>Fiado</dt>
              <dd className="tabular">{formatRD(fiado)}</dd>
            </div>
            <div>
              <dt>Abonado</dt>
              <dd className="tabular">{formatRD(abonado)}</dd>
            </div>
          </dl>
        </section>
      )}

      <section
        aria-label="Datos de contacto"
        className="flex flex-col gap-2 rounded-lg border border-line bg-surface-raised p-4 shadow-card"
      >
        <h2 className="text-etiqueta">Datos de contacto</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-cuerpo">
          <dt className="text-ink-muted">Teléfono</dt>
          <dd className="tabular">
            {cliente.telefono ? formatTelefono(cliente.telefono) : 'Sin teléfono'}
          </dd>
          <dt className="text-ink-muted">Correo</dt>
          <dd className="break-all">
            {cliente.email ? (
              <a href={`mailto:${cliente.email}`} className="text-brand-ink underline">
                {cliente.email}
              </a>
            ) : (
              'Sin correo'
            )}
          </dd>
          <dt className="text-ink-muted">Dirección</dt>
          <dd>{cliente.direccion ?? 'Sin dirección'}</dd>
          <dt className="text-ink-muted">Cumpleaños</dt>
          <dd>{cliente.cumpleanos ? formatCumpleanos(cliente.cumpleanos) : 'Sin fecha'}</dd>
          {cliente.nota && (
            <>
              <dt className="text-ink-muted">Nota</dt>
              <dd>{cliente.nota}</dd>
            </>
          )}
        </dl>
      </section>

      {usaFiado && (
        <div className="flex flex-col gap-3">
          {saldo > 0 && (
            <Button
              onClick={() => {
                setAviso(null);
                setAbonando(true);
              }}
            >
              <HandCoins size={20} strokeWidth={1.75} aria-hidden />
              Registrar abono
            </Button>
          )}
          {recordatorio ? (
            <a
              href={recordatorio}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-md border border-line-strong px-4 text-base font-bold text-ink hover:bg-surface-sunken"
            >
              <MessageCircle size={20} strokeWidth={1.75} aria-hidden />
              Recordar por WhatsApp
            </a>
          ) : (
            saldo > 0 &&
            !cliente.telefono && (
              <p className="text-sm text-ink-muted">
                Agrega su teléfono para enviarle un recordatorio por WhatsApp.
              </p>
            )
          )}
        </div>
      )}

      {usaFiado && (
        <section aria-labelledby="titulo-movimientos" className="flex flex-col gap-2">
          <h2 id="titulo-movimientos" className="text-titulo-2">
            Estado de cuenta
          </h2>
          {movimientos.length === 0 ? (
            <p className="text-cuerpo text-ink-muted">Todavía no tiene fiados ni abonos.</p>
          ) : (
            <ul aria-label="Movimientos del cliente">
              {[...movimientos].reverse().map((m) => (
                <FilaMovimiento
                  key={`${m.tipo}-${m.id}`}
                  m={m}
                  onAnular={
                    esDueno && m.tipo === 'ABONO' && !m.anulado
                      ? () => {
                          setAviso(null);
                          setAnulando({ id: m.id, monto: m.monto });
                        }
                      : undefined
                  }
                />
              ))}
            </ul>
          )}
        </section>
      )}

      {esDueno && cliente.activo && (
        <Button
          variant="danger"
          onClick={() => {
            setDesactivando(true);
          }}
        >
          <UserX size={20} strokeWidth={1.75} aria-hidden />
          Desactivar cliente
        </Button>
      )}

      <AbonoSheet
        clienteId={cliente.id}
        nombre={cliente.nombre}
        saldo={saldo}
        open={abonando}
        onClose={() => {
          setAbonando(false);
        }}
        onAbonado={setAviso}
      />
      {esDueno && (
        <>
          <AnularAbonoSheet
            abono={anulando}
            onClose={() => {
              setAnulando(null);
            }}
            onAnulado={setAviso}
          />
          <ClienteFormSheet
            open={editando}
            cliente={cliente}
            onClose={() => {
              setEditando(false);
            }}
            onGuardado={() => {
              setAviso('Guardamos los datos del cliente.');
            }}
          />
          <Dialogo
            open={desactivando}
            titulo={`¿Desactivar a ${cliente.nombre}?`}
            confirmar="Desactivar cliente"
            peligro
            ocupado={desactivar.isPending}
            onCerrar={() => {
              setDesactivando(false);
              desactivar.reset();
            }}
            onConfirmar={() => {
              desactivar.mutate(undefined, {
                onSuccess: () => {
                  setDesactivando(false);
                  setAviso(`Desactivamos a ${cliente.nombre}.`);
                },
              });
            }}
          >
            {desactivar.isError
              ? desactivar.error.message
              : saldo > 0
                ? `No se borra: conserva su historial y todavía debe ${formatRD(saldo)}. No podrás fiarle hasta activarlo de nuevo.`
                : 'No se borra: conserva su historial. No podrás fiarle hasta activarlo de nuevo.'}
          </Dialogo>
        </>
      )}
    </div>
  );
}
