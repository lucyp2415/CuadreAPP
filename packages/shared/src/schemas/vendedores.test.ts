import { describe, expect, it } from 'vitest';
import {
  calcularComision,
  crearVendedorSchema,
  formatCedula,
  guardarRangosComisionSchema,
  MENSAJE_CEDULA,
  porcentajePorRangos,
  type RangoComision,
} from './vendedores';

const RANGOS: RangoComision[] = [
  { desde: 100_000_00, comisionPct: 700 },
  { desde: 0, comisionPct: 300 },
  { desde: 50_000_00, comisionPct: 500 },
];

describe('porcentajePorRangos', () => {
  it('elige el rango con el "desde" más alto que no pasa de lo vendido', () => {
    expect(porcentajePorRangos(0, RANGOS)).toBe(300);
    expect(porcentajePorRangos(49_999_99, RANGOS)).toBe(300);
    expect(porcentajePorRangos(50_000_00, RANGOS)).toBe(500);
    expect(porcentajePorRangos(80_000_00, RANGOS)).toBe(500);
    expect(porcentajePorRangos(250_000_00, RANGOS)).toBe(700);
  });

  it('sin llegar al primer rango, o sin rangos, es 0', () => {
    expect(porcentajePorRangos(10_000_00, [{ desde: 20_000_00, comisionPct: 500 }])).toBe(0);
    expect(porcentajePorRangos(10_000_00, [])).toBe(0);
  });

  it('el % se aplica a todo lo vendido (RD$ 80,000 al 5 % = RD$ 4,000)', () => {
    const vendido = 80_000_00;
    expect(calcularComision(vendido, porcentajePorRangos(vendido, RANGOS))).toBe(4_000_00);
  });
});

describe('crearVendedorSchema', () => {
  it('normaliza cédula y teléfono; los datos personales son opcionales', () => {
    expect(
      crearVendedorSchema.parse({
        nombre: 'María',
        cedula: '001-1234567-8',
        telefono: '809 555 0123',
        direccion: 'Calle Duarte',
      }),
    ).toEqual({
      nombre: 'María',
      cedula: '00112345678',
      telefono: '8095550123',
      direccion: 'Calle Duarte',
    });
    expect(crearVendedorSchema.parse({ nombre: 'Ana', cedula: '' }).cedula).toBeNull();
    expect(formatCedula('00112345678')).toBe('001-1234567-8');
  });

  it('rechaza una cédula que no tiene 11 dígitos y ya no acepta comisión', () => {
    expect(
      crearVendedorSchema.safeParse({ nombre: 'A', cedula: '0011234' }).error?.issues[0]?.message,
    ).toBe(MENSAJE_CEDULA);
    expect(crearVendedorSchema.safeParse({ nombre: 'A', comisionPorcentaje: 5 }).success).toBe(
      false,
    );
  });
});

describe('guardarRangosComisionSchema', () => {
  it('acepta la tabla y una lista vacía (apaga los rangos)', () => {
    expect(
      guardarRangosComisionSchema.parse({
        rangos: [{ desde: 0, comisionPorcentaje: 2.5 }],
      }).rangos,
    ).toEqual([{ desde: 0, comisionPorcentaje: 2.5 }]);
    expect(guardarRangosComisionSchema.parse({ rangos: [] }).rangos).toEqual([]);
  });

  it('rechaza dos rangos que empiezan en el mismo monto, % fuera de 0–100 y montos negativos', () => {
    const repetidos = guardarRangosComisionSchema.safeParse({
      rangos: [
        { desde: 0, comisionPorcentaje: 2 },
        { desde: 0, comisionPorcentaje: 3 },
      ],
    });
    expect(repetidos.error?.issues[0]?.message).toMatch(/mismo monto/);
    expect(
      guardarRangosComisionSchema.safeParse({ rangos: [{ desde: 0, comisionPorcentaje: 101 }] })
        .success,
    ).toBe(false);
    expect(
      guardarRangosComisionSchema.safeParse({ rangos: [{ desde: -1, comisionPorcentaje: 1 }] })
        .success,
    ).toBe(false);
  });
});
