import { describe, expect, it } from 'vitest';
import {
  abrirCajaSchema,
  cerrarCajaSchema,
  efectivoEsperado,
  historialCajaSchema,
  resultadoCuadre,
} from './caja';

describe('caja', () => {
  it('esperado = inicial + ventas en efectivo + abonos en efectivo − gastos en efectivo', () => {
    expect(
      efectivoEsperado({
        montoInicial: 100000,
        ventasEfectivo: 250000,
        abonosEfectivo: 30000,
        gastosEfectivo: 45000,
      }),
    ).toBe(335000);
  });

  it('nombra el resultado según la diferencia', () => {
    expect(resultadoCuadre(0)).toBe('CUADRADA');
    expect(resultadoCuadre(500)).toBe('SOBRANTE');
    expect(resultadoCuadre(-1)).toBe('FALTANTE');
  });

  it('valida montos', () => {
    expect(abrirCajaSchema.safeParse({ montoInicial: 0 }).success).toBe(true);
    expect(abrirCajaSchema.safeParse({ montoInicial: -5 }).success).toBe(false);
    expect(cerrarCajaSchema.safeParse({}).error?.issues[0]?.message).toBe(
      'Escribe cuánto efectivo contaste.',
    );
    expect(historialCajaSchema.parse({})).toEqual({ limite: 30 });
  });
});
