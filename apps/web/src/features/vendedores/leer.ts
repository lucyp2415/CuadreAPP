import { toCents } from '@cuadre/shared';

/** "5", "2.5" o "2,5" → número; vacío o con letras → NaN (el esquema compartido da el mensaje). */
export function leerPorcentaje(texto: string): number {
  const limpio = texto.trim().replace(',', '.');
  return /^\d+(\.\d*)?$/.test(limpio) ? Number(limpio) : Number.NaN;
}

/** "50000", "50,000" o "50000.50" (pesos) → centavos; vacío o mal escrito → NaN. */
export function leerPesos(texto: string): number {
  const limpio = texto
    .trim()
    .replace(/^RD\$\s*/i, '')
    .replaceAll(',', '');
  return /^\d+(\.\d{1,2})?$/.test(limpio) ? toCents(limpio) : Number.NaN;
}
