import {
  formatPorcentaje,
  formatRD,
  guardarRangosComisionSchema,
  MAX_RANGOS_COMISION,
  type RangoComision,
} from '@cuadre/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Aviso, Button, Encabezado, Input } from '../../components/ui';
import { leerPesos, leerPorcentaje } from './leer';
import { useGuardarRangosComision, useRangosComision } from './vendedores-api';

interface Fila {
  clave: number;
  desde: string;
  porcentaje: string;
}

let siguienteClave = 1;
const filaNueva = (desde = '', porcentaje = ''): Fila => ({
  clave: siguienteClave++,
  desde,
  porcentaje,
});

/** Texto de cada rango: "De RD$ 0.00 a RD$ 49,999.99" o "RD$ 100,000.00 o más". */
function textoRango(rangos: RangoComision[], i: number): string {
  const actual = rangos[i];
  const siguiente = rangos[i + 1];
  if (!actual) return '';
  return siguiente
    ? `De ${formatRD(actual.desde)} a ${formatRD(siguiente.desde - 1)}`
    : `${formatRD(actual.desde)} o más`;
}

/** Tabla de rangos ya ordenada (para mostrar cómo queda). */
export function TablaRangos({ rangos }: { rangos: RangoComision[] }) {
  return (
    <ul aria-label="Rangos de comisión" className="flex flex-col gap-1 text-cuerpo">
      {rangos.map((r, i) => (
        <li key={i} className="flex justify-between gap-3 tabular">
          <span>{textoRango(rangos, i)}</span>
          <span className="font-semibold">{formatPorcentaje(r.comisionPct)}</span>
        </li>
      ))}
    </ul>
  );
}

function FormRangos({
  iniciales,
  hayGuardados,
}: {
  iniciales: RangoComision[];
  hayGuardados: boolean;
}) {
  const guardar = useGuardarRangosComision();
  const [filas, setFilas] = useState<Fila[]>(() =>
    iniciales.length > 0
      ? iniciales.map((r) => filaNueva(String(r.desde / 100), String(r.comisionPct / 100)))
      : [filaNueva('0')],
  );
  const [errores, setErrores] = useState<Record<number, { desde?: string; porcentaje?: string }>>(
    {},
  );
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cambiar = (clave: number, campo: 'desde' | 'porcentaje', valor: string) => {
    setFilas((fs) => fs.map((f) => (f.clave === clave ? { ...f, [campo]: valor } : f)));
    setErrores((e) => ({ ...e, [clave]: { ...e[clave], [campo]: undefined } }));
    setAviso(null);
  };

  // Lo que se puede leer de lo escrito, ordenado: así se ve cómo queda la tabla.
  const vista: RangoComision[] = filas
    .map((f) => ({ desde: leerPesos(f.desde), comisionPct: leerPorcentaje(f.porcentaje) * 100 }))
    .filter((r) => Number.isFinite(r.desde) && Number.isFinite(r.comisionPct))
    .sort((a, b) => a.desde - b.desde);

  const enviar = (rangos: { desde: number; comisionPorcentaje: number }[]) => {
    const r = guardarRangosComisionSchema.safeParse({ rangos });
    if (!r.success) {
      setError(r.error.issues[0]?.message ?? 'Revisa los rangos.');
      return;
    }
    guardar.mutate(r.data, {
      onSuccess: (guardados) => {
        setAviso(
          guardados.length === 0
            ? 'Quitamos los rangos: cada vendedora vuelve a su % fijo.'
            : 'Guardamos los rangos. Reportes ya calcula la comisión con ellos.',
        );
        setFilas(
          guardados.map((g) => filaNueva(String(g.desde / 100), String(g.comisionPct / 100))),
        );
      },
    });
  };

  const guardarFilas = () => {
    setError(null);
    setAviso(null);
    const nuevosErrores: typeof errores = {};
    const rangos = filas.map((f) => {
      const desde = leerPesos(f.desde);
      const porcentaje = leerPorcentaje(f.porcentaje);
      const e: { desde?: string; porcentaje?: string } = {};
      if (!Number.isFinite(desde)) e.desde = 'Escribe un monto como 50000 o 50,000.00.';
      if (!Number.isFinite(porcentaje)) e.porcentaje = 'Escribe el % como 5 o 2.5.';
      if (e.desde ?? e.porcentaje) nuevosErrores[f.clave] = e;
      return { desde, comisionPorcentaje: porcentaje };
    });
    setErrores(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) return;
    enviar(rangos);
  };

  return (
    <div className="flex flex-col gap-4">
      <ol aria-label="Rangos" className="flex flex-col gap-3">
        {filas.map((f, i) => (
          <li
            key={f.clave}
            className="flex flex-col gap-3 rounded-lg border border-line bg-surface-raised p-4 shadow-card"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-etiqueta">Rango {i + 1}</span>
              <button
                type="button"
                aria-label={`Quitar el rango ${String(i + 1)}`}
                onClick={() => {
                  setFilas((fs) => fs.filter((x) => x.clave !== f.clave));
                  setAviso(null);
                }}
                className="flex h-12 w-12 items-center justify-center rounded-md text-danger hover:bg-danger-soft"
              >
                <Trash2 size={20} strokeWidth={1.75} aria-hidden />
              </button>
            </div>
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
              <Input
                label={`Desde (RD$) del rango ${String(i + 1)}`}
                inputMode="decimal"
                autoComplete="off"
                placeholder="Ej.: 50000"
                value={f.desde}
                error={errores[f.clave]?.desde}
                onChange={(e) => {
                  cambiar(f.clave, 'desde', e.target.value);
                }}
              />
              <Input
                label={`Comisión (%) del rango ${String(i + 1)}`}
                inputMode="decimal"
                autoComplete="off"
                placeholder="Ej.: 5"
                value={f.porcentaje}
                error={errores[f.clave]?.porcentaje}
                onChange={(e) => {
                  cambiar(f.clave, 'porcentaje', e.target.value);
                }}
              />
            </div>
          </li>
        ))}
      </ol>

      {filas.length < MAX_RANGOS_COMISION && (
        <Button
          variant="secondary"
          onClick={() => {
            setFilas((fs) => [...fs, filaNueva()]);
            setAviso(null);
          }}
        >
          <Plus size={20} strokeWidth={1.75} aria-hidden />
          Agregar rango
        </Button>
      )}

      {vista.length > 0 && (
        <section
          aria-label="Así queda"
          className="flex flex-col gap-2 rounded-lg bg-brand-soft p-4 text-brand-ink"
        >
          <h2 className="text-etiqueta">Así queda (según lo vendido en el período)</h2>
          <TablaRangos rangos={vista} />
          {vista[0] && vista[0].desde > 0 && (
            <p className="text-sm">Por debajo de {formatRD(vista[0].desde)} no se gana comisión.</p>
          )}
        </section>
      )}

      <div aria-live="polite" className="flex flex-col gap-2">
        {error && <Aviso tipo="error">{error}</Aviso>}
        {guardar.isError && <Aviso tipo="error">{guardar.error.message}</Aviso>}
        {aviso && <Aviso tipo="exito">{aviso}</Aviso>}
      </div>

      <Button block disabled={guardar.isPending} onClick={guardarFilas}>
        {guardar.isPending ? 'Guardando…' : 'Guardar rangos'}
      </Button>
      {hayGuardados && (
        <Button
          variant="secondary"
          block
          disabled={guardar.isPending}
          onClick={() => {
            setError(null);
            enviar([]);
          }}
        >
          Quitar los rangos y usar el % fijo de cada vendedora
        </Button>
      )}
    </div>
  );
}

/** Ajustes → Comisión por rangos de venta. Solo el dueño. */
export function RangosComisionPage() {
  const rangos = useRangosComision();
  return (
    <div className="flex flex-col gap-4">
      <Encabezado titulo="Comisión por rangos" volverA="/ajustes" volverLabel="Volver a Ajustes" />
      <p className="text-cuerpo text-ink-muted">
        La comisión de cada vendedora sale de cuánto vendió en el período del reporte (por ejemplo,
        el mes). Ese total escoge el rango, y el % del rango se aplica a todo lo vendido. Ej.: si
        vendió RD$ 80,000 y el rango desde RD$ 50,000 paga 5 %, gana RD$ 4,000. Los rangos son
        iguales para todas.
      </p>
      {rangos.isError ? (
        <Aviso tipo="error">{rangos.error.message}</Aviso>
      ) : rangos.isPending ? (
        <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando rangos…</p>
      ) : (
        <FormRangos iniciales={rangos.data} hayGuardados={rangos.data.length > 0} />
      )}
    </div>
  );
}
