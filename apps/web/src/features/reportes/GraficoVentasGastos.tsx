import { type DiaReporte, formatRD, SIGNO_MENOS } from '@cuadre/shared';
import { type PointerEvent, useId, useState } from 'react';
import { fechaCorta, montoCompacto } from './formato';

const ALTO = 200;
const MARGEN = { arriba: 12, abajo: 22, izquierda: 52, derecha: 8 };
/** Un tope del eje tan cerca del cero que su etiqueta lo taparía no se rotula. */
const SEPARACION_MINIMA = 16;
const ANCHO = 360;

/** Columna con la punta redondeada (4px) y la base recta, creciendo desde la línea base. */
function columna(x: number, ancho: number, base: number, alto: number, haciaArriba: boolean) {
  if (alto <= 0) return '';
  const r = Math.min(4, alto, ancho / 2);
  const punta = haciaArriba ? base - alto : base + alto;
  const s = haciaArriba ? 1 : -1; // hacia dónde se curva desde la punta
  return [
    `M${x},${base}`,
    `V${punta + s * r}`,
    `Q${x},${punta} ${x + r},${punta}`,
    `H${x + ancho - r}`,
    `Q${x + ancho},${punta} ${x + ancho},${punta + s * r}`,
    `V${base}Z`,
  ].join(' ');
}

/** Un valor "redondo" para el tope del eje (1, 2 o 5 × 10ⁿ). */
function tope(valor: number): number {
  if (valor <= 0) return 0;
  const potencia = 10 ** Math.floor(Math.log10(valor));
  const paso = [1, 2, 5, 10].find((m) => m * potencia >= valor) ?? 10;
  return paso * potencia;
}

/**
 * Ventas (+) hacia arriba y gastos (−) hacia abajo de la misma línea base, en una sola escala.
 * La posición y el signo dicen qué es cada columna (no solo el color); la tabla de abajo da
 * todos los valores. Al pasar el dedo o el ratón, un recuadro muestra el día.
 */
export function GraficoVentasGastos({
  dias: todos,
  conGastos = true,
}: {
  dias: DiaReporte[];
  /** En falso (cajero) solo se dibujan las ventas. */
  conGastos?: boolean;
}) {
  const dias = conGastos ? todos : todos.map((d) => ({ ...d, gastos: 0 }));
  const idTitulo = useId();
  const [activo, setActivo] = useState<number | null>(null);

  const maxVentas = tope(Math.max(0, ...dias.map((d) => d.ventas)));
  const maxGastos = tope(Math.max(0, ...dias.map((d) => d.gastos)));
  const total = maxVentas + maxGastos || 1;
  const alto = ALTO - MARGEN.arriba - MARGEN.abajo;
  const base = MARGEN.arriba + (alto * maxVentas) / total;
  const escala = alto / total;
  const anchoUtil = ANCHO - MARGEN.izquierda - MARGEN.derecha;
  const ranura = anchoUtil / Math.max(dias.length, 1);
  // Columnas finas: máximo 24px, y aire entre días.
  const ancho = Math.max(1, Math.min(24, ranura * 0.6));

  const alMover = (e: PointerEvent<SVGSVGElement>) => {
    const caja = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - caja.left) / caja.width) * ANCHO - MARGEN.izquierda;
    const i = Math.floor(x / ranura);
    setActivo(i >= 0 && i < dias.length ? i : null);
  };

  const dia = activo === null ? null : dias[activo];
  const etiquetasX =
    dias.length <= 7
      ? dias.map((_, i) => i)
      : [0, Math.floor((dias.length - 1) / 2), dias.length - 1];

  return (
    <figure className="flex flex-col gap-2" aria-labelledby={idTitulo}>
      <p className="text-sm text-ink-muted">Montos en RD$.</p>
      <figcaption id={idTitulo} className="sr-only">
        {conGastos ? 'Ventas y gastos por día.' : 'Ventas por día.'} Los valores están en la tabla
        de abajo.
      </figcaption>
      <ul aria-hidden className="flex gap-4 text-sm text-ink-muted">
        <li className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm bg-positivo" /> + Ventas (arriba)
        </li>
        {conGastos && (
          <li className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm bg-danger" /> {SIGNO_MENOS} Gastos (abajo)
          </li>
        )}
      </ul>
      <div className="relative">
        <svg
          viewBox={`0 0 ${String(ANCHO)} ${String(ALTO)}`}
          className="w-full touch-pan-y select-none"
          aria-hidden
          onPointerMove={alMover}
          onPointerDown={alMover}
          onPointerLeave={() => {
            setActivo(null);
          }}
        >
          {/* Eje: tope de ventas, cero y tope de gastos. */}
          {maxVentas > 0 && base - MARGEN.arriba >= SEPARACION_MINIMA && (
            <text
              x={MARGEN.izquierda - 6}
              y={MARGEN.arriba + 4}
              textAnchor="end"
              className="fill-ink-muted text-nota"
            >
              +{montoCompacto(maxVentas, false)}
            </text>
          )}
          <text
            x={MARGEN.izquierda - 6}
            y={base + 4}
            textAnchor="end"
            className="fill-ink-muted text-nota"
          >
            0
          </text>
          {maxGastos > 0 && ALTO - MARGEN.abajo - base >= SEPARACION_MINIMA && (
            <text
              x={MARGEN.izquierda - 6}
              y={ALTO - MARGEN.abajo}
              textAnchor="end"
              className="fill-ink-muted text-nota"
            >
              {SIGNO_MENOS}
              {montoCompacto(maxGastos, false)}
            </text>
          )}

          {activo !== null && (
            <rect
              x={MARGEN.izquierda + activo * ranura}
              y={MARGEN.arriba}
              width={ranura}
              height={alto}
              className="fill-surface-sunken"
            />
          )}

          {dias.map((d, i) => {
            const x = MARGEN.izquierda + i * ranura + (ranura - ancho) / 2;
            return (
              <g key={d.dia}>
                <path
                  d={columna(x, ancho, base - 1, d.ventas * escala, true)}
                  className="fill-positivo"
                />
                <path
                  d={columna(x, ancho, base + 1, d.gastos * escala, false)}
                  className="fill-danger"
                />
              </g>
            );
          })}

          <line
            x1={MARGEN.izquierda}
            x2={ANCHO - MARGEN.derecha}
            y1={base}
            y2={base}
            className="stroke-line-strong"
            strokeWidth={1}
          />

          {etiquetasX.map((i) => (
            <text
              key={i}
              x={MARGEN.izquierda + i * ranura + ranura / 2}
              y={ALTO - 6}
              textAnchor={
                dias.length > 7 && i === dias.length - 1
                  ? 'end'
                  : dias.length > 7 && i === 0
                    ? 'start'
                    : 'middle'
              }
              className="fill-ink-muted text-nota"
            >
              {fechaCorta(dias[i]?.dia ?? '')}
            </text>
          ))}
        </svg>

        {dia && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 right-0 flex flex-col gap-0.5 rounded-md border border-line bg-surface-raised px-3 py-2 text-sm shadow-card"
          >
            <span className="font-bold">{fechaCorta(dia.dia)}</span>
            <span className="tabular">+ Ventas {formatRD(dia.ventas)}</span>
            {conGastos && (
              <span className="tabular">
                {SIGNO_MENOS} Gastos {formatRD(dia.gastos)}
              </span>
            )}
          </div>
        )}
      </div>
    </figure>
  );
}
