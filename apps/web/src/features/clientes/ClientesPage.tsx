import {
  type ClienteDatos,
  diaEnRD,
  formatCumpleanos,
  formatRD,
  formatTelefono,
  nombreCliente,
} from '@cuadre/shared';
import { ChevronRight, Download, Search, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Amount, Aviso, Badge, Button, Chip, EmptyState, Encabezado } from '../../components/ui';
import { useDebounced } from '../../lib/useDebounced';
import { useSesion } from '../auth/sesion';
import { useUsaFiado } from '../negocio/negocio-api';
import { api } from '../../lib/api';
import { useClientes, useDeudores } from './clientes-api';
import { csvClientes, descargarArchivo } from './exportar';
import { ClienteFormSheet } from './ClienteFormSheet';

function iniciales(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
}

/** Etiqueta del saldo: "Debe RD$ …", "A favor RD$ …" o "Al día" (texto, no solo color). */
export function EtiquetaSaldo({ saldo }: { saldo: number }) {
  if (saldo > 0) return <Badge variant="fiado">Debe {formatRD(saldo)}</Badge>;
  if (saldo < 0) return <Badge variant="pagado">A favor {formatRD(-saldo)}</Badge>;
  return <Badge variant="neutral">Al día</Badge>;
}

function FilaCliente({ cliente, conSaldo }: { cliente: ClienteDatos; conSaldo: boolean }) {
  return (
    <li>
      <Link
        to={`/clientes/${cliente.id}`}
        className="flex min-h-16 items-center gap-3 border-b border-line py-3 hover:bg-surface-sunken"
      >
        <span
          aria-hidden
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-mango-soft text-etiqueta font-bold text-mango-ink"
        >
          {iniciales(nombreCliente(cliente))}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-cuerpo font-semibold">{nombreCliente(cliente)}</span>
          {(cliente.telefono ?? cliente.email ?? cliente.cumpleanos) && (
            <span className="truncate text-sm text-ink-muted tabular">
              {[
                cliente.telefono && formatTelefono(cliente.telefono),
                cliente.email,
                cliente.cumpleanos && `Cumple el ${formatCumpleanos(cliente.cumpleanos)}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </span>
        <span className="flex flex-col items-end gap-1">
          {conSaldo && <EtiquetaSaldo saldo={cliente.saldo} />}
          {!cliente.activo && <Badge variant="neutral">Desactivado</Badge>}
        </span>
        <ChevronRight size={20} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
      </Link>
    </li>
  );
}

/** Pantalla 9 (sección 6): deudores con su saldo y lista de clientes. */
export function ClientesPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const esDueno = useSesion((s) => s.usuario?.rol === 'DUENO');
  // Sin fiado no hay "quién debe": se ve la lista de todos.
  const usaFiado = useUsaFiado();
  const desactivados = esDueno && params.get('ver') === 'desactivados';
  const todos = !desactivados && (params.get('ver') === 'todos' || !usaFiado);
  const [texto, setTexto] = useState('');
  const buscar = useDebounced(texto.trim());
  const [nuevo, setNuevo] = useState(false);
  const [descarga, setDescarga] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);
  const [descargando, setDescargando] = useState(false);

  /** Todos los clientes activos, con sus datos de contacto, en un archivo para Excel. */
  const descargar = async () => {
    setDescargando(true);
    setDescarga(null);
    try {
      const todos = await api<ClienteDatos[]>('/clientes');
      descargarArchivo(`clientes-${diaEnRD()}.csv`, csvClientes(todos), 'text/csv;charset=utf-8');
      const conCorreo = todos.filter((c) => c.email).length;
      setDescarga({
        tipo: 'exito',
        texto: `Descargamos ${String(todos.length)} ${todos.length === 1 ? 'cliente' : 'clientes'} (${String(conCorreo)} con correo).`,
      });
    } catch (e) {
      setDescarga({
        tipo: 'error',
        texto: e instanceof Error ? e.message : 'No pudimos descargar.',
      });
    } finally {
      setDescargando(false);
    }
  };

  const deudores = useDeudores(usaFiado);
  const conLista = todos || desactivados || buscar !== '';
  const clientes = useClientes(buscar, conLista, desactivados);
  const lista = conLista ? clientes : null;

  const ver = (valor: 'deben' | 'todos' | 'desactivados') => {
    setParams(valor === 'deben' ? {} : { ver: valor }, { replace: true });
  };

  const filas: ClienteDatos[] | undefined = lista ? lista.data : deudores.data?.deudores;
  const cargando = lista ? lista.isPending : deudores.isPending;
  const error = lista ? lista.error : deudores.error;

  return (
    <div className="flex flex-col gap-4">
      <Encabezado
        titulo="Clientes"
        volverA="/mas"
        volverLabel="Volver a Más"
        accion={
          <Button
            onClick={() => {
              setNuevo(true);
            }}
          >
            <UserPlus size={20} strokeWidth={1.75} aria-hidden />
            Nuevo
          </Button>
        }
      />

      {usaFiado && (
        <section
          aria-label="Fiado por cobrar"
          className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-raised p-4 shadow-card"
        >
          <span className="flex flex-col">
            <span className="text-etiqueta">Por cobrar</span>
            <span className="text-sm text-ink-muted tabular">
              {deudores.data
                ? `${String(deudores.data.deudores.length)} ${deudores.data.deudores.length === 1 ? 'cliente debe' : 'clientes deben'}`
                : 'Calculando…'}
            </span>
          </span>
          <Amount cents={deudores.data?.total ?? 0} />
        </section>
      )}

      <div className="relative">
        <Search
          size={20}
          strokeWidth={1.75}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
        />
        <input
          type="search"
          aria-label="Buscar cliente por nombre o teléfono"
          placeholder="Buscar por nombre, teléfono o correo"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
          }}
          className="h-12 w-full rounded-md border border-line-strong bg-surface-raised pr-3 pl-10 text-cuerpo text-ink placeholder:text-ink-muted"
        />
      </div>

      {(!buscar || desactivados) && (usaFiado || esDueno) && (
        <div role="group" aria-label="Ver" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {usaFiado && (
            <Chip
              activo={!todos && !desactivados}
              onClick={() => {
                ver('deben');
              }}
            >
              Deben
            </Chip>
          )}
          <Chip
            activo={todos}
            onClick={() => {
              ver(usaFiado ? 'todos' : 'deben');
            }}
          >
            Todos
          </Chip>
          {esDueno && (
            <Chip
              activo={desactivados}
              onClick={() => {
                ver('desactivados');
              }}
            >
              Desactivados
            </Chip>
          )}
        </div>
      )}

      {esDueno && (
        <div className="flex flex-col gap-2">
          <Button
            variant="secondary"
            disabled={descargando}
            onClick={() => {
              void descargar();
            }}
          >
            <Download size={20} strokeWidth={1.75} aria-hidden />
            {descargando ? 'Preparando…' : 'Descargar clientes (Excel)'}
          </Button>
          {descarga && <Aviso tipo={descarga.tipo}>{descarga.texto}</Aviso>}
        </div>
      )}

      {error ? (
        <Aviso tipo="error">{error.message}</Aviso>
      ) : cargando || !filas ? (
        <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando clientes…</p>
      ) : filas.length === 0 ? (
        <EmptyState
          icon={Users}
          titulo={
            buscar
              ? 'No hay clientes con ese nombre'
              : desactivados
                ? 'No hay clientes desactivados'
                : todos
                  ? 'Aún no tienes clientes'
                  : 'Nadie te debe'
          }
        >
          {!buscar && !todos && !desactivados
            ? 'Cuando vendas fiado, el cliente aparece aquí. Tus clientes frecuentes están en “Todos”.'
            : undefined}
        </EmptyState>
      ) : (
        <ul aria-label="Clientes">
          {filas.map((c) => (
            <FilaCliente key={c.id} cliente={c} conSaldo={usaFiado} />
          ))}
        </ul>
      )}

      <ClienteFormSheet
        open={nuevo}
        onClose={() => {
          setNuevo(false);
        }}
        onGuardado={(cliente) => {
          void navigate(`/clientes/${cliente.id}`);
        }}
      />
    </div>
  );
}
