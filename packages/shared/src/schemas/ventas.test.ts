import { describe, expect, it } from 'vitest';
import { diaEnRD, rangoUtcDeDias } from '../fechas';
import {
  anularVentaSchema,
  calcularVenta,
  crearVentaSchema,
  descuentoPorcentajeSchema,
  formatPorcentaje,
  listarVentasSchema,
  numeroVenta,
  porcentajeACentesimas,
} from './ventas';

function primerMensaje(resultado: { success: boolean; error?: { issues: { message: string }[] } }) {
  return resultado.error?.issues[0]?.message;
}

describe('calcularVenta', () => {
  const refresco = { nombre: 'Refresco', cantidad: 2, precioUnit: 5900, tasa: 18 as const };
  const arroz = { nombre: 'Arroz', cantidad: 3, precioUnit: 3250, tasa: 0 as const };

  it('con precios que incluyen ITBIS, el total es la suma de precios', () => {
    const venta = calcularVenta([refresco, arroz], true);
    // Refresco: 11800 con ITBIS incluido → base 10000 + ITBIS 1800. Arroz exento: 9750.
    expect(venta).toMatchObject({ subtotal: 19750, itbis: 1800, total: 21550 });
    expect(venta.lineas[0]).toMatchObject({ itbis: 1800, total: 11800 });
  });

  it('con precios sin ITBIS, el ITBIS se suma encima', () => {
    const venta = calcularVenta([refresco, arroz], false);
    // 11800 × 18 % = 2124.
    expect(venta).toMatchObject({ subtotal: 21550, itbis: 2124, total: 23674 });
  });

  it('el descuento baja la base y el ITBIS se calcula sobre lo que queda', () => {
    // 2 refrescos de 59.00 con ITBIS incluido = 118.00, 10 % → 106.20.
    const venta = calcularVenta([refresco], true, 1000);
    expect(venta).toMatchObject({ subtotal: 10000, descuento: 1000, itbis: 1620, total: 10620 });
    // La línea muestra el precio de lista.
    expect(venta.lineas[0]).toMatchObject({ total: 11800, itbis: 1620 });

    const sinItbis = calcularVenta([refresco, arroz], false, 2550);
    expect(sinItbis.subtotal - sinItbis.descuento + sinItbis.itbis).toBe(sinItbis.total);
    expect(calcularVenta([refresco], true, 10_000)).toMatchObject({ total: 0, itbis: 0 });
  });

  it('sin descuento da lo mismo que antes', () => {
    expect(calcularVenta([refresco, arroz], true, 0)).toEqual(
      calcularVenta([refresco, arroz], true),
    );
  });

  it('valida y muestra el porcentaje', () => {
    expect(porcentajeACentesimas(10.5)).toBe(1050);
    expect(porcentajeACentesimas(33.33)).toBe(3333);
    expect(formatPorcentaje(1050)).toBe('10.5 %');
    expect(formatPorcentaje(1000)).toBe('10 %');
    expect(descuentoPorcentajeSchema.safeParse(10.555).success).toBe(false);
    expect(descuentoPorcentajeSchema.safeParse(101).success).toBe(false);
    expect(descuentoPorcentajeSchema.safeParse(12.75).success).toBe(true);
  });

  it('siempre cuadra: subtotal − descuento + ITBIS = total', () => {
    for (const incluido of [true, false]) {
      for (let pct = 0; pct <= 10_000; pct += 733) {
        for (let precio = 1; precio < 400; precio += 37) {
          const v = calcularVenta(
            [{ nombre: 'x', cantidad: 3, precioUnit: precio, tasa: 18 }],
            incluido,
            pct,
          );
          expect(v.subtotal - v.descuento + v.itbis).toBe(v.total);
        }
      }
    }
  });

  it('siempre cuadra: subtotal + ITBIS = total', () => {
    for (const incluido of [true, false]) {
      for (let precio = 1; precio < 400; precio += 7) {
        const v = calcularVenta(
          [{ nombre: 'x', cantidad: 3, precioUnit: precio, tasa: 18 }],
          incluido,
        );
        expect(v.subtotal + v.itbis).toBe(v.total);
      }
    }
  });
});

describe('crearVentaSchema', () => {
  it('acepta productos y venta libre con valores por defecto', () => {
    expect(
      crearVentaSchema.parse({
        items: [{ productoId: 'p1', cantidad: 2 }, { precioUnit: 15000 }],
        metodoPago: 'EFECTIVO',
        recibido: 50000,
      }),
    ).toEqual({
      items: [
        { productoId: 'p1', cantidad: 2 },
        { nombre: 'Venta libre', precioUnit: 15000, itbis: 0, cantidad: 1 },
      ],
      metodoPago: 'EFECTIVO',
      recibido: 50000,
    });
  });

  it('un producto solo acepta precioUnit (precio especial) mayor que cero; nada de otros campos', () => {
    const con = (item: Record<string, unknown>) =>
      crearVentaSchema.safeParse({ items: [item], metodoPago: 'EFECTIVO' }).success;
    expect(con({ productoId: 'p1', cantidad: 1, precioUnit: 4500 })).toBe(true);
    expect(con({ productoId: 'p1', cantidad: 1, precioUnit: 0 })).toBe(false);
    expect(con({ productoId: 'p1', cantidad: 1, precio: 4500 })).toBe(false);
    expect(con({ productoId: 'p1', cantidad: 1, total: 4500 })).toBe(false);
  });

  it('exige al menos una línea y cliente para fiado', () => {
    expect(primerMensaje(crearVentaSchema.safeParse({ items: [], metodoPago: 'TARJETA' }))).toBe(
      'La venta necesita al menos un producto.',
    );
    expect(
      primerMensaje(
        crearVentaSchema.safeParse({
          items: [{ productoId: 'p', cantidad: 1 }],
          metodoPago: 'FIADO',
        }),
      ),
    ).toBe('Para vender fiado elige el cliente.');
  });

  it('pide motivo para anular', () => {
    expect(primerMensaje(anularVentaSchema.safeParse({ motivo: ' ' }))).toBe(
      'Escribe por qué anulas la venta.',
    );
  });
});

describe('listarVentasSchema', () => {
  it('valida el rango', () => {
    expect(listarVentasSchema.safeParse({ desde: '2026-12-01', hasta: '2026-12-04' }).success).toBe(
      true,
    );
    expect(
      primerMensaje(listarVentasSchema.safeParse({ desde: '2026-12-05', hasta: '2026-12-04' })),
    ).toBe('La fecha "desde" va antes de "hasta".');
    expect(listarVentasSchema.safeParse({ desde: '2026-13-01', hasta: '2026-13-01' }).success).toBe(
      false,
    );
  });
});

describe('fechas en Santo Domingo', () => {
  it('un día local va de 04:00 UTC a 04:00 UTC del día siguiente', () => {
    const { inicio, fin } = rangoUtcDeDias('2026-12-04', '2026-12-04');
    expect(inicio.toISOString()).toBe('2026-12-04T04:00:00.000Z');
    expect(fin.toISOString()).toBe('2026-12-05T04:00:00.000Z');
  });

  it('a las 11 p. m. en RD sigue siendo el mismo día aunque en UTC ya sea mañana', () => {
    expect(diaEnRD(new Date('2026-12-05T03:00:00Z'))).toBe('2026-12-04');
  });

  it('formatea el número de venta', () => {
    expect(numeroVenta(7)).toBe('#10007');
    expect(numeroVenta(12_345)).toBe('#22345');
  });
});
