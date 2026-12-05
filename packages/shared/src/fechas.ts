import { ZONA_HORARIA } from './enums';

/**
 * Desfase de Santo Domingo respecto a UTC. República Dominicana usa UTC−4 todo el año
 * (no tiene horario de verano), así que un día local es un rango fijo de 24 h en UTC.
 */
export const DESFASE_RD = '-04:00';

const diaLocal = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Día de `fecha` en Santo Domingo como `AAAA-MM-DD` (por defecto, hoy). */
export function diaEnRD(fecha: Date = new Date()): string {
  return diaLocal.format(fecha);
}

/**
 * Rango UTC `[inicio, fin)` que cubre los días locales `desde` a `hasta` (inclusive),
 * para filtrar en la BD (que guarda UTC).
 */
export function rangoUtcDeDias(desde: string, hasta: string): { inicio: Date; fin: Date } {
  const inicio = new Date(`${desde}T00:00:00${DESFASE_RD}`);
  const fin = new Date(`${hasta}T00:00:00${DESFASE_RD}`);
  fin.setUTCDate(fin.getUTCDate() + 1);
  return { inicio, fin };
}

/** `dia` (`AAAA-MM-DD`) más `n` días. */
export function sumarDias(dia: string, n: number): string {
  const fecha = new Date(`${dia}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + n);
  return fecha.toISOString().slice(0, 10);
}

/** Todos los días de `desde` a `hasta`, inclusive. */
export function diasEntre(desde: string, hasta: string): string[] {
  const dias: string[] = [];
  for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) dias.push(dia);
  return dias;
}
