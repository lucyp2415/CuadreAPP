import type { ClienteDatos } from '@cuadre/shared';
import { describe, expect, it } from 'vitest';
import { csvClientes } from './exportar';

const base: ClienteDatos = {
  id: 'c',
  nombre: 'Rosa',
  apellido: 'Peña',
  telefono: '8095550123',
  email: 'rosa@correo.com',
  direccion: 'Calle Duarte #12, Santiago',
  nota: null,
  cumpleanos: null,
  activo: true,
  saldo: 0,
};

describe('csvClientes', () => {
  it('arma el CSV para Excel con BOM, encabezados y comillas donde hace falta', () => {
    const csv = csvClientes([
      { ...base, cumpleanos: '03-14' },
      { ...base, apellido: null, email: null, telefono: null },
    ]);
    expect(csv).toBe(
      '﻿Nombre,Apellido,Teléfono,Correo,Dirección,Cumpleaños\r\n' +
        'Rosa,Peña,809-555-0123,rosa@correo.com,"Calle Duarte #12, Santiago",14 de marzo\r\n' +
        'Rosa,,,,"Calle Duarte #12, Santiago",\r\n',
    );
  });

  it('no deja que una celda se ejecute como fórmula en Excel', () => {
    const csv = csvClientes([
      { ...base, nombre: '=HYPERLINK("http://x")', telefono: '+34612345678' },
    ]);
    expect(csv).toContain('"\'=HYPERLINK(""http://x"")"');
    expect(csv).toContain(",'+34612345678,");
  });
});
