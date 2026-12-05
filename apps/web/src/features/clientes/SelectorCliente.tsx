import { type ClienteDatos, formatTelefono, nombreCliente } from '@cuadre/shared';
import { Search, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui';
import { useDebounced } from '../../lib/useDebounced';
import { useClientes } from './clientes-api';
import { ClienteFormSheet } from './ClienteFormSheet';
import { EtiquetaSaldo } from './ClientesPage';

const MAX_RESULTADOS = 8;

/**
 * Elegir (o crear al momento) el cliente de una venta: obligatorio al fiar, opcional en las
 * demás (clientes frecuentes).
 */
export function SelectorCliente({
  cliente,
  onCambiar,
  titulo = '¿A quién le fías?',
  etiqueta = 'Cliente del fiado',
}: {
  cliente: ClienteDatos | null;
  onCambiar: (cliente: ClienteDatos | null) => void;
  /** Pregunta encima del buscador. */
  titulo?: string;
  /** Nombre accesible del cliente elegido. */
  etiqueta?: string;
}) {
  const [texto, setTexto] = useState('');
  const buscar = useDebounced(texto.trim());
  const [creando, setCreando] = useState(false);
  const clientes = useClientes(buscar, cliente === null);

  if (cliente) {
    return (
      <section
        aria-label={etiqueta}
        className="flex items-center gap-3 rounded-md border border-brand bg-brand-soft p-3 text-brand-ink"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-cuerpo font-semibold">{nombreCliente(cliente)}</span>
          <span className="text-sm">
            {cliente.telefono ? formatTelefono(cliente.telefono) : 'Sin teléfono'}
          </span>
        </span>
        <EtiquetaSaldo saldo={cliente.saldo} />
        <Button
          variant="secondary"
          onClick={() => {
            onCambiar(null);
          }}
        >
          Cambiar
        </Button>
      </section>
    );
  }

  const lista = clientes.data?.slice(0, MAX_RESULTADOS) ?? [];

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-etiqueta text-ink">{titulo}</legend>
      <div className="relative">
        <Search
          size={20}
          strokeWidth={1.75}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
        />
        <input
          type="search"
          aria-label="Buscar cliente"
          placeholder="Buscar por nombre, teléfono o correo"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
          }}
          className="h-12 w-full rounded-md border border-line-strong bg-surface-raised pr-3 pl-10 text-cuerpo text-ink placeholder:text-ink-muted"
        />
      </div>
      {clientes.isError && (
        <p role="alert" className="text-sm font-semibold text-danger-ink">
          {clientes.error.message}
        </p>
      )}
      {lista.length > 0 && (
        <ul aria-label="Clientes encontrados" className="flex flex-col gap-2">
          {lista.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  onCambiar(c);
                }}
                className="flex min-h-14 w-full items-center gap-3 rounded-md border border-line-strong px-4 py-2 text-left hover:bg-surface-sunken"
              >
                <span className="min-w-0 flex-1 truncate text-cuerpo font-semibold">
                  {nombreCliente(c)}
                </span>
                <EtiquetaSaldo saldo={c.saldo} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {clientes.data && lista.length === 0 && buscar && (
        <p className="text-sm text-ink-muted">No hay clientes con ese nombre.</p>
      )}
      <Button
        variant="secondary"
        onClick={() => {
          setCreando(true);
        }}
      >
        <UserPlus size={20} strokeWidth={1.75} aria-hidden />
        {buscar ? `Nuevo cliente: ${buscar}` : 'Nuevo cliente'}
      </Button>
      <ClienteFormSheet
        open={creando}
        nombreInicial={buscar}
        onClose={() => {
          setCreando(false);
        }}
        onGuardado={onCambiar}
      />
    </fieldset>
  );
}
