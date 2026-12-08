import {
  type ClienteDatos,
  descuentoPorcentajeSchema,
  formatRD,
  type MetodoDinero,
  type MetodoPago,
  porcentajeACentesimas,
  SIGNO_MENOS,
} from '@cuadre/shared';
import { Percent, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router';
import {
  Aviso,
  BarraAccion,
  Button,
  Encabezado,
  Input,
  MoneyInput,
  Opciones,
} from '../../components/ui';
import { AvisoCajaCerrada } from '../caja/AvisoCajaCerrada';
import { useCajaActual } from '../caja/caja-api';
import { SelectorCliente } from '../clientes/SelectorCliente';
import { useNegocio } from '../negocio/negocio-api';
import { useVendedores } from '../vendedores/vendedores-api';
import { useCrearVenta } from '../ventas/ventas-api';
import { itemsParaApi, totalesDe, useCarrito } from './carrito';
import { PARTES } from './pago-combinado';
import { RepartoPago } from './RepartoPago';

const METODOS = [
  { valor: 'EFECTIVO', label: 'Efectivo' },
  { valor: 'TARJETA', label: 'Tarjeta' },
  { valor: 'TRANSFERENCIA', label: 'Transferencia' },
  { valor: 'FIADO', label: 'Fiado', detalle: 'Lo paga después' },
  { valor: 'MIXTO', label: 'Combinado', detalle: 'Dos o tres métodos' },
] satisfies { valor: MetodoPago; label: string; detalle?: string }[];

/** Billetes para tocar en vez de escribir (el total exacto va primero). */
const BILLETES = [10000, 20000, 50000, 100000, 200000];

/** Pantalla 4 (sección 6): método de pago, efectivo recibido y devuelta. */
export function CobroPage() {
  const navigate = useNavigate();
  const negocio = useNegocio().data;
  const lineas = useCarrito((s) => s.lineas);
  const vaciar = useCarrito((s) => s.vaciar);
  const crear = useCrearVenta();
  const cajaCerrada = useCajaActual().data?.caja === null;
  const [recibido, setRecibido] = useState(0);
  // Obligatorio al fiar; en las demás ventas, opcional (clientes frecuentes).
  const [cliente, setCliente] = useState<ClienteDatos | null>(null);
  const [conCliente, setConCliente] = useState(false);
  const [conDescuento, setConDescuento] = useState(false);
  const [descuentoTexto, setDescuentoTexto] = useState('');
  const [partes, setPartes] = useState<Record<MetodoDinero, number>>({
    EFECTIVO: 0,
    TARJETA: 0,
    TRANSFERENCIA: 0,
  });

  const { register, control } = useForm<{ metodo: MetodoPago; vendedorId: string }>({
    defaultValues: { metodo: 'EFECTIVO', vendedorId: '' },
  });
  const metodo = useWatch({ control, name: 'metodo' });
  const vendedorId = useWatch({ control, name: 'vendedorId' });
  // Quién atendió: obligatorio si el negocio tiene vendedores activos.
  const vendedores = (useVendedores().data ?? []).filter((v) => v.activo);
  const faltaVendedor = vendedores.length > 0 && !vendedorId;

  if (lineas.length === 0 && !crear.isSuccess) return <Navigate to="/vender" replace />;

  // Descuento escrito como porcentaje ("10" o "12.5"); vacío = sin descuento.
  const textoPct = descuentoTexto.trim().replace(',', '.');
  const pctLeido = descuentoPorcentajeSchema.safeParse(
    textoPct === '' ? 0 : /^\d+(\.\d*)?$/.test(textoPct) ? Number(textoPct) : Number.NaN,
  );
  const errorDescuento = pctLeido.success
    ? undefined
    : (pctLeido.error.issues[0]?.message ?? 'Escribe un porcentaje válido.');
  const porcentaje = pctLeido.success ? pctLeido.data : 0;
  const { total, subtotal, descuento, itbis } = totalesDe(
    lineas,
    negocio?.preciosIncluyenItbis ?? true,
    porcentajeACentesimas(porcentaje),
  );
  const efectivo = metodo === 'EFECTIVO';
  // Sin escribir nada se asume el monto exacto.
  const entregado = recibido === 0 ? total : recibido;
  const falta = efectivo && entregado < total;
  const devuelta = efectivo && !falta ? entregado - total : 0;
  const fiado = metodo === 'FIADO';
  const faltaCliente = fiado && !cliente;
  const mixto = metodo === 'MIXTO';
  const pagos = PARTES.filter((m) => partes[m] > 0).map((m) => ({ metodo: m, monto: partes[m] }));
  const repartido = pagos.reduce((s, p) => s + p.monto, 0);
  const mixtoIncompleto = mixto && (pagos.length < 2 || repartido !== total);

  const confirmar = () => {
    crear.mutate(
      {
        items: itemsParaApi(lineas),
        metodoPago: metodo,
        // En el combinado la parte en efectivo se toma exacta (sin devuelta).
        recibido: efectivo ? entregado : null,
        ...(mixto ? { pagos } : {}),
        ...(cliente ? { clienteId: cliente.id } : {}),
        ...(porcentaje > 0 ? { descuentoPorcentaje: porcentaje } : {}),
        ...(vendedorId ? { vendedorId } : {}),
      },
      {
        onSuccess: (venta) => {
          vaciar();
          void navigate(`/ventas/${venta.id}`, { replace: true, state: { nueva: true } });
        },
      },
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <Encabezado titulo="Cobrar" volverA="/vender" volverLabel="Volver a la venta" />

      <section
        aria-label="Total a cobrar"
        className="flex flex-col items-center gap-1 rounded-lg border border-line bg-surface-raised px-4 py-5 shadow-card"
      >
        <span className="text-etiqueta text-ink-muted">Total</span>
        <span aria-live="polite" className="text-monto-xl tabular">
          {formatRD(total)}
        </span>
        <span className="text-center text-sm text-ink-muted tabular">
          Subtotal {formatRD(subtotal)}
          {descuento > 0 && (
            <>
              {' '}
              · Descuento {SIGNO_MENOS}
              {formatRD(descuento)}
            </>
          )}{' '}
          · ITBIS {formatRD(itbis)}
        </span>
      </section>

      {conDescuento ? (
        <div className="flex flex-col gap-2">
          <Input
            label="Descuento (%)"
            inputMode="decimal"
            autoComplete="off"
            placeholder="Ej.: 10"
            value={descuentoTexto}
            error={errorDescuento}
            hint={
              descuento > 0
                ? `Le rebajas ${formatRD(descuento)} antes del ITBIS.`
                : 'Se aplica a toda la venta.'
            }
            onChange={(e) => {
              setDescuentoTexto(e.target.value);
            }}
          />
          <Button
            variant="secondary"
            onClick={() => {
              setDescuentoTexto('');
              setConDescuento(false);
            }}
          >
            Quitar descuento
          </Button>
        </div>
      ) : (
        <Button
          variant="secondary"
          onClick={() => {
            setConDescuento(true);
          }}
        >
          <Percent size={20} strokeWidth={1.75} aria-hidden />
          Agregar descuento
        </Button>
      )}

      {vendedores.length > 0 && (
        <Opciones
          legend="¿Quién atendió?"
          opciones={vendedores.map((v) => ({ valor: v.id, label: v.nombre }))}
          registro={register('vendedorId')}
          columnas={2}
          hint={faltaVendedor ? 'Elige quién atendió para poder confirmar.' : undefined}
        />
      )}

      <Opciones
        legend="¿Cómo te pagaron?"
        opciones={
          negocio?.usaFiado === false ? METODOS.filter((m) => m.valor !== 'FIADO') : METODOS
        }
        registro={register('metodo')}
        columnas={2}
      />

      {fiado ? (
        <SelectorCliente cliente={cliente} onCambiar={setCliente} />
      ) : cliente || conCliente ? (
        <div className="flex flex-col gap-2">
          <SelectorCliente
            cliente={cliente}
            onCambiar={setCliente}
            titulo="Cliente (opcional)"
            etiqueta="Cliente de la venta"
          />
          <Button
            variant="secondary"
            onClick={() => {
              setCliente(null);
              setConCliente(false);
            }}
          >
            Vender sin cliente
          </Button>
        </div>
      ) : (
        <Button
          variant="secondary"
          onClick={() => {
            setConCliente(true);
          }}
        >
          <UserRound size={20} strokeWidth={1.75} aria-hidden />
          Agregar cliente (opcional)
        </Button>
      )}

      {mixto && <RepartoPago total={total} partes={partes} onCambiar={setPartes} />}

      {efectivo && (
        <div className="flex flex-col gap-3">
          <div
            role="group"
            aria-label="Billetes"
            className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
          >
            {[total, ...BILLETES.filter((b) => b > total)].slice(0, 4).map((monto, i) => (
              <Button
                key={monto}
                variant="secondary"
                className="shrink-0"
                onClick={() => {
                  setRecibido(monto);
                }}
              >
                {i === 0 ? 'Exacto' : formatRD(monto)}
              </Button>
            ))}
          </div>
          <MoneyInput label="Efectivo recibido" value={recibido} onChange={setRecibido} />
          <p aria-live="polite" className="flex items-baseline justify-between gap-3">
            {falta ? (
              <span className="text-cuerpo font-semibold text-danger-ink">
                Faltan {formatRD(total - entregado)}
              </span>
            ) : (
              <>
                <span className="text-cuerpo font-semibold">Devuelta</span>
                <span className="text-titulo-1 tabular">{formatRD(devuelta)}</span>
              </>
            )}
          </p>
        </div>
      )}

      {cajaCerrada && <AvisoCajaCerrada />}
      {crear.isError && <Aviso tipo="error">{crear.error.message}</Aviso>}

      <BarraAccion>
        {/* Por qué no se puede confirmar, junto al botón (si no, el aviso queda arriba y no se ve). */}
        <p aria-live="polite" className="text-sm font-semibold text-danger-ink empty:hidden">
          {faltaVendedor
            ? 'Para confirmar, elige arriba quién atendió.'
            : faltaCliente
              ? 'Para fiar, elige el cliente.'
              : falta
                ? 'El efectivo recibido no alcanza para el total.'
                : mixtoIncompleto
                  ? 'Reparte todo el total entre los métodos del pago combinado.'
                  : errorDescuento !== undefined
                    ? 'Revisa el descuento.'
                    : null}
        </p>
        <Button
          variant="cobrar"
          block
          disabled={
            falta ||
            faltaCliente ||
            faltaVendedor ||
            mixtoIncompleto ||
            cajaCerrada ||
            errorDescuento !== undefined ||
            crear.isPending
          }
          onClick={confirmar}
        >
          {crear.isPending
            ? 'Registrando…'
            : fiado
              ? `Fiar ${formatRD(total)}${cliente ? ` a ${cliente.nombre.split(' ')[0] ?? ''}` : ''}`
              : `Confirmar venta ${formatRD(total)}`}
        </Button>
      </BarraAccion>
    </div>
  );
}
