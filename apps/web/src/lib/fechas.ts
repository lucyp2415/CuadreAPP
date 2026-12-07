import { ZONA_HORARIA } from '@cuadre/shared';

const fechaHora = new Intl.DateTimeFormat('es-DO', {
  timeZone: ZONA_HORARIA,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const fechaLarga = new Intl.DateTimeFormat('es-DO', {
  timeZone: ZONA_HORARIA,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** Fecha en palabras en la zona del negocio, p. ej. "7 de diciembre de 2026". */
export function formatFecha(fecha: Date): string {
  return fechaLarga.format(fecha);
}

/** Fecha y hora en la zona del negocio (America/Santo_Domingo), p. ej. "03/12/2026 5:30 p. m.". */
export function formatFechaHora(fecha: Date): string {
  return fechaHora.format(fecha);
}
