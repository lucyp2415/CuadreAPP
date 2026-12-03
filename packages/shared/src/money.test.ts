import { describe, expect, it } from 'vitest';
import { calcItbis, formatRD, SIGNO_MENOS, toCents } from './money';

describe('toCents', () => {
  it.each([
    [0, 0],
    [1, 100],
    [1250, 125000],
    [1250.5, 125050],
    [0.1 + 0.2, 30],
    [19.99, 1999],
    [1.005, 101],
    [-15.5, -1550],
  ])('convierte el número %s a %s centavos', (pesos, esperado) => {
    expect(toCents(pesos)).toBe(esperado);
  });

  it.each([
    ['1250', 125000],
    ['1,250.50', 125050],
    ['RD$ 1,250.00', 125000],
    ['rd$1,250', 125000],
    ['  45.5 ', 4550],
    ['.75', 75],
    ['10.', 1000],
    ['-20', -2000],
    [`${SIGNO_MENOS}20.25`, -2025],
    ['2.345', 235],
    ['2.344', 234],
  ])('convierte el texto "%s" a %s centavos', (texto, esperado) => {
    expect(toCents(texto)).toBe(esperado);
  });

  it('no devuelve -0', () => {
    expect(Object.is(toCents('-0'), 0)).toBe(true);
  });

  it.each(['', 'abc', '1.2.3', '.', '-', '12a', 'RD$'])('rechaza "%s"', (texto) => {
    expect(() => toCents(texto)).toThrow(TypeError);
  });

  it('rechaza números no finitos', () => {
    expect(() => toCents(Number.NaN)).toThrow(TypeError);
    expect(() => toCents(Number.POSITIVE_INFINITY)).toThrow(TypeError);
  });

  it('rechaza montos fuera del rango seguro', () => {
    expect(() => toCents('999999999999999999')).toThrow(RangeError);
  });
});

describe('formatRD', () => {
  it.each([
    [0, 'RD$ 0.00'],
    [5, 'RD$ 0.05'],
    [100, 'RD$ 1.00'],
    [125000, 'RD$ 1,250.00'],
    [123456789, 'RD$ 1,234,567.89'],
    [-125050, `${SIGNO_MENOS}RD$ 1,250.50`],
  ])('formatea %s como "%s"', (cents, esperado) => {
    expect(formatRD(cents)).toBe(esperado);
  });

  it('agrega + a los positivos cuando se pide el signo', () => {
    expect(formatRD(125000, { signo: true })).toBe('+RD$ 1,250.00');
    expect(formatRD(-100, { signo: true })).toBe(`${SIGNO_MENOS}RD$ 1.00`);
    expect(formatRD(0, { signo: true })).toBe('RD$ 0.00');
  });

  it('rechaza montos que no son centavos enteros', () => {
    expect(() => formatRD(12.5)).toThrow(RangeError);
  });

  it('es inverso de toCents', () => {
    for (const cents of [0, 1, 99, 100, 125050, 99999999]) {
      expect(toCents(formatRD(cents))).toBe(cents);
    }
  });
});

describe('calcItbis', () => {
  it('con tasa 0 no hay ITBIS', () => {
    expect(calcItbis(10000, 0, true)).toEqual({ base: 10000, itbis: 0, total: 10000 });
    expect(calcItbis(10000, 0, false)).toEqual({ base: 10000, itbis: 0, total: 10000 });
  });

  it('extrae el ITBIS cuando el precio ya lo incluye', () => {
    // RD$ 118.00 con ITBIS incluido → base 100.00 + ITBIS 18.00
    expect(calcItbis(11800, 18, true)).toEqual({ base: 10000, itbis: 1800, total: 11800 });
  });

  it('suma el ITBIS cuando el precio no lo incluye', () => {
    expect(calcItbis(10000, 18, false)).toEqual({ base: 10000, itbis: 1800, total: 11800 });
  });

  it('redondea al centavo más cercano', () => {
    // 100.00 incluido: 10000 × 18 / 118 = 1525.42… → 1525
    expect(calcItbis(10000, 18, true)).toEqual({ base: 8475, itbis: 1525, total: 10000 });
    // 0.03 sin incluir: 3 × 18 / 100 = 0.54 → 1
    expect(calcItbis(3, 18, false)).toEqual({ base: 3, itbis: 1, total: 4 });
    // 0.02 sin incluir: 0.36 → 0
    expect(calcItbis(2, 18, false)).toEqual({ base: 2, itbis: 0, total: 2 });
  });

  it('siempre cuadra: base + itbis = total', () => {
    for (let monto = 0; monto <= 5000; monto += 7) {
      for (const incluido of [true, false]) {
        const { base, itbis, total } = calcItbis(monto, 18, incluido);
        expect(base + itbis).toBe(total);
        expect(Number.isInteger(itbis)).toBe(true);
      }
    }
  });

  it('rechaza tasas no permitidas y montos no enteros', () => {
    // @ts-expect-error tasa fuera del tipo TasaItbis
    expect(() => calcItbis(1000, 16, true)).toThrow(RangeError);
    expect(() => calcItbis(10.5, 18, true)).toThrow(RangeError);
  });
});
