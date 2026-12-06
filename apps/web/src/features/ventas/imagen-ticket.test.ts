import { NEGOCIO } from '../../test/api-falsa';
import { describe, expect, it } from 'vitest';
import { COLUMNAS, lineasTicket, partir } from './imagen-ticket';

const BASE = {
  negocio: NEGOCIO,
  numero: 7,
  fecha: new Date('2026-12-04T18:30:00.000Z'),
  items: [
    { cantidad: 1, nombre: 'ARIANA GRANDE MINI GIFT SET EDICION ESPECIAL', total: 245000 },
    { cantidad: 2, nombre: 'Refresco', total: 11800 },
  ],
  subtotal: 256800,
  itbis: 0,
  total: 256800,
  metodoPago: 'EFECTIVO' as const,
  recibido: 300000,
  devuelta: 43200,
};

const textos = (t: Parameters<typeof lineasTicket>[0]) =>
  lineasTicket(t).flatMap((l) => (l.tipo === 'texto' ? [l.texto] : ['---']));

describe('imagen del ticket', () => {
  it('parte los textos largos por palabras', () => {
    expect(partir('uno dos tres cuatro', 9)).toEqual(['uno dos', 'tres', 'cuatro']);
    expect(partir('ABCDEFGHIJ', 4)).toEqual(['ABCD', 'EFGH', 'IJ']);
  });

  it('alinea los montos a la derecha y baja los nombres largos', () => {
    const lineas = textos(BASE);
    expect(lineas.every((l) => l.length <= COLUMNAS)).toBe(true);
    expect(lineas).toContain('2 × Refresco'.padEnd(COLUMNAS - 'RD$ 118.00'.length) + 'RD$ 118.00');
    const gift = lineas.findIndex((l) => l.startsWith('1 × ARIANA'));
    expect(lineas[gift + 1]?.endsWith('RD$ 2,450.00')).toBe(true);
    expect(lineas).toContain('Devuelta'.padEnd(COLUMNAS - 'RD$ 432.00'.length) + 'RD$ 432.00');
  });

  it('marca la venta anulada', () => {
    const anulada = lineasTicket({ ...BASE, anulada: true }).find(
      (l) => l.tipo === 'texto' && l.texto === 'VENTA ANULADA',
    );
    expect(anulada).toMatchObject({ fuerte: true, alerta: true, centro: true });
  });
});
