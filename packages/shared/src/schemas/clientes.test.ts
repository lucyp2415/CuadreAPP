import { describe, expect, it } from 'vitest';
import {
  anularAbonoSchema,
  crearAbonoSchema,
  crearClienteSchema,
  enlaceWhatsAppA,
  formatCumpleanos,
  formatTelefono,
  MENSAJE_TELEFONO,
  mensajeRecordatorio,
} from './clientes';
import { crearGastoSchema } from './gastos';
import { fechaLimiteCambio } from './negocio';

function primerMensaje(r: { error?: { issues: { message: string }[] } }) {
  return r.error?.issues[0]?.message;
}

describe('cumpleaños del cliente', () => {
  it('acepta día y mes reales, también el 29 de febrero', () => {
    expect(crearClienteSchema.parse({ nombre: 'Rosa', cumpleanos: '03-14' }).cumpleanos).toBe(
      '03-14',
    );
    expect(crearClienteSchema.parse({ nombre: 'Rosa', cumpleanos: '02-29' }).cumpleanos).toBe(
      '02-29',
    );
    expect(crearClienteSchema.parse({ nombre: 'Rosa', cumpleanos: '' }).cumpleanos).toBeNull();
  });

  it('rechaza fechas que no existen', () => {
    for (const malo of ['02-30', '13-01', '04-31', '3-14', '1990-03-14']) {
      expect(
        primerMensaje(crearClienteSchema.safeParse({ nombre: 'Rosa', cumpleanos: malo })),
      ).toBe('Elige el día y el mes del cumpleaños.');
    }
  });

  it('se muestra como "14 de marzo"', () => {
    expect(formatCumpleanos('03-14')).toBe('14 de marzo');
    expect(formatCumpleanos('12-01')).toBe('1 de diciembre');
  });
});

describe('fechaLimiteCambio', () => {
  it('suma los días de cambio; con 0 no hay fecha', () => {
    const vendida = new Date('2026-12-07T15:00:00Z');
    expect(fechaLimiteCambio(vendida, 5)?.toISOString()).toBe('2026-12-12T15:00:00.000Z');
    expect(fechaLimiteCambio(vendida, 0)).toBeNull();
  });
});

describe('crearClienteSchema', () => {
  it('normaliza el teléfono dominicano', () => {
    for (const tel of ['809-555-0123', '(809) 555 0123', '+1 809 555 0123', '18095550123']) {
      expect(crearClienteSchema.parse({ nombre: 'Rosa', telefono: tel }).telefono).toBe(
        '8095550123',
      );
    }
    expect(crearClienteSchema.parse({ nombre: 'Rosa', telefono: '' }).telefono).toBeNull();
  });

  it('acepta extranjeros con + o 00 y el código del país', () => {
    for (const [tel, guardado] of [
      ['+34 612 34 56 78', '+34612345678'],
      ['0034612345678', '+34612345678'],
      ['+1 (305) 555-0123', '+13055550123'],
    ]) {
      expect(crearClienteSchema.parse({ nombre: 'Rosa', telefono: tel }).telefono).toBe(guardado);
    }
    expect(enlaceWhatsAppA('+34612345678', 'Hola')).toBe('https://wa.me/34612345678?text=Hola');
    expect(formatTelefono('+34612345678')).toBe('+34612345678');
  });

  it('rechaza teléfonos incompletos o extranjeros sin código de país', () => {
    expect(
      primerMensaje(crearClienteSchema.safeParse({ nombre: 'Rosa', telefono: '555-0123' })),
    ).toBe(MENSAJE_TELEFONO);
    expect(crearClienteSchema.safeParse({ nombre: 'Rosa', telefono: '7865550123' }).success).toBe(
      false,
    );
  });

  it('exige el nombre', () => {
    expect(primerMensaje(crearClienteSchema.safeParse({ nombre: '  ' }))).toBe(
      'Escribe el nombre del cliente.',
    );
  });
});

describe('WhatsApp', () => {
  it('arma el enlace con el código de país', () => {
    expect(formatTelefono('8095550123')).toBe('809-555-0123');
    expect(enlaceWhatsAppA('8095550123', 'Hola, Rosa')).toBe(
      'https://wa.me/18095550123?text=Hola%2C%20Rosa',
    );
    expect(mensajeRecordatorio('Rosa', 'Colmado Pepe', 'RD$ 250.00')).toContain(
      'balance pendiente de RD$ 250.00',
    );
  });
});

describe('abonos y gastos', () => {
  it('pide motivo para anular un abono', () => {
    expect(anularAbonoSchema.safeParse({ motivo: '  ' }).error?.issues[0]?.message).toBe(
      'Escribe por qué anulas el abono.',
    );
    expect(anularAbonoSchema.parse({ motivo: ' Se registró dos veces ' })).toEqual({
      motivo: 'Se registró dos veces',
    });
  });

  it('no aceptan fiado ni montos en cero', () => {
    expect(
      crearAbonoSchema.safeParse({ clienteId: 'c1', monto: 100, metodoPago: 'FIADO' }).success,
    ).toBe(false);
    expect(
      primerMensaje(
        crearAbonoSchema.safeParse({ clienteId: 'c1', monto: 0, metodoPago: 'EFECTIVO' }),
      ),
    ).toBe('El abono tiene que ser mayor que cero.');
    expect(
      primerMensaje(
        crearGastoSchema.safeParse({ monto: 5000, concepto: '', metodoPago: 'EFECTIVO' }),
      ),
    ).toBe('Escribe en qué gastaste.');
    expect(
      crearGastoSchema.parse({
        monto: 5000,
        concepto: 'Hielo',
        categoria: '',
        metodoPago: 'EFECTIVO',
      }).categoria,
    ).toBeNull();
  });
});
