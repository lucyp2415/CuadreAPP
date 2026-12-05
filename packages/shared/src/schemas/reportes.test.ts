import { describe, expect, it } from 'vitest';
import { diasEntre, sumarDias } from '../fechas';
import { productosTopSchema, rangoReporteSchema } from './reportes';

describe('reportes', () => {
  it('valida el rango (hasta un año)', () => {
    expect(rangoReporteSchema.safeParse({ desde: '2026-01-01', hasta: '2026-12-31' }).success).toBe(
      true,
    );
    expect(
      rangoReporteSchema.safeParse({ desde: '2025-01-01', hasta: '2026-12-31' }).error?.issues[0]
        ?.message,
    ).toBe('Consulta como máximo 366 días a la vez.');
    expect(
      rangoReporteSchema.safeParse({ desde: '2026-12-05', hasta: '2026-12-01' }).error?.issues[0]
        ?.message,
    ).toBe('La fecha "desde" va antes de "hasta".');
    expect(productosTopSchema.parse({ desde: '2026-12-01', hasta: '2026-12-01' }).limite).toBe(10);
  });

  it('cuenta los días del rango, cruzando meses', () => {
    expect(diasEntre('2026-11-29', '2026-12-02')).toEqual([
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
  });
});
