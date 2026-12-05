/** `2026-12-05` → `5 dic.` */
const corta = new Intl.DateTimeFormat('es-DO', { timeZone: 'UTC', day: 'numeric', month: 'short' });

export function fechaCorta(dia: string): string {
  return corta.format(new Date(`${dia}T12:00:00Z`));
}

/**
 * Monto corto para un eje: `RD$ 950`, `RD$ 12 mil`, `RD$ 1.5 M` (centavos de entrada). Sin
 * `conMoneda` queda solo el número, y en miles desde 1,000 (`950`, `5 mil`), para un eje angosto.
 */
export function montoCompacto(cents: number, conMoneda = true): string {
  const pesos = Math.abs(cents) / 100;
  const prefijo = conMoneda ? 'RD$ ' : '';
  if (pesos >= 1_000_000) {
    return `${prefijo}${(pesos / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 1 })} M`;
  }
  if (pesos >= (conMoneda ? 10_000 : 1000))
    return `${prefijo}${Math.round(pesos / 1000).toLocaleString('en-US')} mil`;
  return `${prefijo}${Math.round(pesos).toLocaleString('en-US')}`;
}
