import { formatRD, type MetodoDinero } from '@cuadre/shared';
import { useState } from 'react';
import { Button, MoneyInput } from '../../components/ui';
import { cn } from '../../lib/cn';

import { PARTES } from './pago-combinado';

const NOMBRE: Record<MetodoDinero, string> = {
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta',
  TRANSFERENCIA: 'Transferencia',
};

/**
 * Pago combinado: se elige qué método escribir y un solo teclado pone su monto. Las partes
 * tienen que sumar el total (el backend lo vuelve a comprobar).
 */
export function RepartoPago({
  total,
  partes,
  onCambiar,
}: {
  total: number;
  partes: Record<MetodoDinero, number>;
  onCambiar: (partes: Record<MetodoDinero, number>) => void;
}) {
  const [activo, setActivo] = useState<MetodoDinero>('EFECTIVO');
  const repartido = PARTES.reduce((s, m) => s + partes[m], 0);
  const resto = total - repartido;
  const conMonto = PARTES.filter((m) => partes[m] > 0).length;
  const loQueFalta = Math.max(0, total - (repartido - partes[activo]));

  return (
    <section aria-label="Reparto del pago" className="flex flex-col gap-3">
      <p className="text-etiqueta text-ink">¿Cuánto por cada método?</p>
      <div
        role="group"
        aria-label="Métodos del pago combinado"
        className="grid gap-2 sm:grid-cols-3"
      >
        {PARTES.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={activo === m}
            onClick={() => {
              setActivo(m);
            }}
            className={cn(
              'flex min-h-14 flex-col items-start justify-center rounded-md border px-3 py-2 text-left transition',
              activo === m
                ? 'border-brand bg-brand-soft text-brand-ink'
                : 'border-line bg-surface-raised text-ink hover:bg-surface-sunken',
            )}
          >
            <span className="text-sm font-semibold">{NOMBRE[m]}</span>
            <span className="text-cuerpo font-bold tabular">{formatRD(partes[m])}</span>
          </button>
        ))}
      </div>
      <MoneyInput
        key={activo}
        label={`Monto en ${NOMBRE[activo].toLowerCase()}`}
        value={partes[activo]}
        // Al elegir Combinado o cambiar de método se escribe enseguida con el teclado.
        autoFocus
        onChange={(cents) => {
          onCambiar({ ...partes, [activo]: cents });
        }}
      />
      <Button
        variant="secondary"
        disabled={loQueFalta === partes[activo]}
        onClick={() => {
          onCambiar({ ...partes, [activo]: loQueFalta });
        }}
      >
        Poner lo que falta en {NOMBRE[activo].toLowerCase()} ({formatRD(loQueFalta)})
      </Button>
      <p aria-live="polite" className="text-cuerpo font-semibold">
        {resto > 0 ? (
          <span className="text-danger-ink">Faltan {formatRD(resto)} por repartir</span>
        ) : resto < 0 ? (
          <span className="text-danger-ink">Sobran {formatRD(-resto)}: baja algún monto</span>
        ) : conMonto < 2 ? (
          <span className="text-ink-muted">Usa al menos dos métodos (o elige uno solo arriba)</span>
        ) : (
          <span>Cuadra: {formatRD(total)} repartidos</span>
        )}
      </p>
    </section>
  );
}
