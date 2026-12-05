import { LockKeyhole } from 'lucide-react';
import { Link } from 'react-router';

/** En Vender y Cobrar: sin caja abierta no se vende; lleva directo a abrirla. */
export function AvisoCajaCerrada() {
  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-md border border-line-strong bg-surface-sunken p-4"
    >
      <p className="flex items-start gap-2 text-cuerpo font-semibold">
        <LockKeyhole size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
        La caja está cerrada. Ábrela para poder vender.
      </p>
      <Link
        to="/caja"
        className="inline-flex h-12 items-center justify-center rounded-md bg-brand px-4 text-base font-bold text-on-brand hover:bg-brand-strong"
      >
        Abrir caja
      </Link>
    </div>
  );
}
