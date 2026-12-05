/**
 * Utilidades de dinero. Todos los montos viajan y se guardan como enteros en centavos.
 * El formateo a "RD$ 1,250.00" solo ocurre en la UI.
 */

import { TASAS_ITBIS, type TasaItbis } from './enums';

/** Signo menos tipográfico (U+2212), el que usa la UI para gastos y montos negativos. */
export const SIGNO_MENOS = '−';

function assertCentavos(cents: number, nombre = 'cents'): void {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(`${nombre} debe ser un entero en centavos; se recibió ${cents}`);
  }
}

/**
 * Convierte un monto en pesos a centavos enteros sin pasar por aritmética de punto flotante.
 *
 * Acepta números (`1250.5`) o texto como lo escribe la gente (`"1,250.50"`, `"RD$ 1,250"`, `"-15.5"`).
 * Si trae más de dos decimales, redondea a la mitad alejándose de cero (`1.005` → 101).
 *
 * @throws {TypeError} si el texto no es un monto válido.
 */
export function toCents(pesos: number | string): number {
  let texto: string;
  if (typeof pesos === 'number') {
    if (!Number.isFinite(pesos)) throw new TypeError(`Monto inválido: ${pesos}`);
    // toFixed(6) evita la notación exponencial y conserva lo suficiente para redondear bien.
    texto = pesos.toFixed(6);
  } else {
    texto = pesos.replace(/RD\$/gi, '').replace(/[\s,]/g, '').replace(SIGNO_MENOS, '-');
  }

  const match = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(texto);
  const enteros = match?.[2] ?? '';
  const decimales = match?.[3] ?? '';
  if (!match || (enteros === '' && decimales === '')) {
    throw new TypeError(`Monto inválido: "${String(pesos)}"`);
  }

  const negativo = match[1] === '-';
  const dec = decimales.padEnd(3, '0');
  let cents = Number(enteros || '0') * 100 + Number(dec.slice(0, 2));
  if (Number(dec[2]) >= 5) cents += 1;

  assertCentavos(cents, 'monto');
  return negativo && cents !== 0 ? -cents : cents;
}

export interface FormatRDOptions {
  /** Agrega `+` a los positivos (los negativos siempre llevan `−`). */
  signo?: boolean;
}

/**
 * Formatea centavos como `RD$ 1,250.00` (coma de miles, punto decimal).
 * Los negativos usan el signo menos tipográfico: `−RD$ 1,250.00`.
 */
export function formatRD(cents: number, { signo = false }: FormatRDOptions = {}): string {
  assertCentavos(cents);
  const abs = Math.abs(cents);
  const pesos = Math.trunc(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const centavos = (abs % 100).toString().padStart(2, '0');
  const prefijo = cents < 0 ? SIGNO_MENOS : signo && cents > 0 ? '+' : '';
  return `${prefijo}RD$ ${pesos}.${centavos}`;
}

export interface DesgloseItbis {
  /** Monto antes de ITBIS, en centavos. */
  base: number;
  /** ITBIS, en centavos. */
  itbis: number;
  /** Monto final (base + ITBIS), en centavos. */
  total: number;
}

/** Divide redondeando a la mitad alejándose de cero, solo con enteros. */
export function dividirRedondeado(numerador: number, divisor: number): number {
  const q = Math.trunc(numerador / divisor);
  const resto = numerador - q * divisor;
  return Math.abs(resto) * 2 >= divisor ? q + Math.sign(numerador) : q;
}

/**
 * Calcula el ITBIS de un monto en centavos (normalmente el importe de una línea: precio × cantidad).
 *
 * - `incluido = true`: el monto ya trae ITBIS; se extrae (`itbis = monto × tasa / (100 + tasa)`).
 * - `incluido = false`: el ITBIS se suma encima (`itbis = monto × tasa / 100`).
 *
 * Siempre se cumple `base + itbis === total`.
 */
export function calcItbis(monto: number, tasa: TasaItbis, incluido: boolean): DesgloseItbis {
  assertCentavos(monto, 'monto');
  // Validación en tiempo de ejecución: la tasa puede venir de la BD como `number` cualquiera.
  if (!(TASAS_ITBIS as readonly number[]).includes(tasa)) {
    throw new RangeError(`Tasa de ITBIS no permitida: ${String(tasa)}`);
  }
  if (incluido) {
    const itbis = dividirRedondeado(monto * tasa, 100 + tasa);
    return { base: monto - itbis, itbis, total: monto };
  }
  const itbis = dividirRedondeado(monto * tasa, 100);
  return { base: monto, itbis, total: monto + itbis };
}
