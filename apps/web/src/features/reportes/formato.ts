/** `2026-12-05` → `5 dic.` */
const corta = new Intl.DateTimeFormat('es-DO', { timeZone: 'UTC', day: 'numeric', month: 'short' });

export function fechaCorta(dia: string): string {
  return corta.format(new Date(`${dia}T12:00:00Z`));
}

/** Monto para el eje: `RD$ 950`, `RD$ 12 mil`, `RD$ 1.5 M` (centavos de entrada). */
export function montoCompacto(cents: number): string {
  const pesos = Math.abs(cents) / 100;
  if (pesos >= 1_000_000) {
    return `RD$ ${(pesos / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 1 })} M`;
  }
  if (pesos >= 10_000) return `RD$ ${Math.round(pesos / 1000).toLocaleString('en-US')} mil`;
  return `RD$ ${Math.round(pesos).toLocaleString('en-US')}`;
}
