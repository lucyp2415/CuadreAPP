import type { Vendedor } from '@cuadre/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiFalsa,
  cuerpoEnviado,
  json,
  NEGOCIO,
  reiniciarSesion,
  renderApp,
  sesionDe,
} from '../../test/api-falsa';

const MARIA = {
  id: 'ven-1',
  nombre: 'María',
  cedula: '00112345678',
  telefono: '8095550123',
  direccion: 'Calle Duarte #12',
  activo: true,
};

describe('Vendedores', () => {
  beforeEach(() => {
    reiniciarSesion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('el dueño llega desde Ajustes, registra una vendedora con su ficha y la edita', async () => {
    const usuario = userEvent.setup();
    let lista: Vendedor[] = [MARIA];
    const fetch = apiFalsa({
      'POST /auth/refresh': () => json(200, sesionDe('DUENO')),
      'GET /negocio': () => json(200, NEGOCIO),
      'GET /vendedores': () => json(200, lista),
      'GET /comisiones/rangos': () => json(200, []),
      'POST /vendedores': () => {
        const ana = {
          id: 'ven-2',
          nombre: 'Ana',
          cedula: '40212345678',
          telefono: null,
          direccion: null,
          activo: true,
        };
        lista = [...lista, ana];
        return json(201, ana);
      },
      'PATCH /vendedores/ven-1': () => json(200, { ...MARIA, activo: false }),
    });
    renderApp('/ajustes');

    await usuario.click(await screen.findByRole('link', { name: /Vendedores/ }));
    expect(await screen.findByText('Cédula 001-1234567-8 · 809-555-0123')).toBeInTheDocument();
    // Sin rangos, avisa que no se calculan comisiones.
    expect(screen.getByRole('link', { name: 'Poner los rangos' })).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Agregar' }));
    const hoja = screen.getByRole('dialog', { name: 'Agregar vendedor' });
    expect(within(hoja).queryByLabelText(/Comisión/)).not.toBeInTheDocument();
    await usuario.type(within(hoja).getByLabelText('Nombre'), 'Ana');
    await usuario.type(within(hoja).getByLabelText('Cédula (opcional)'), '402-123');
    await usuario.click(screen.getByRole('button', { name: 'Agregar vendedor' }));
    expect(
      await within(hoja).findByText('La cédula lleva 11 dígitos, como 001-1234567-8.'),
    ).toBeInTheDocument();

    await usuario.clear(within(hoja).getByLabelText('Cédula (opcional)'));
    await usuario.type(within(hoja).getByLabelText('Cédula (opcional)'), '402-1234567-8');
    await usuario.click(screen.getByRole('button', { name: 'Agregar vendedor' }));
    expect(
      await screen.findByText('Agregamos a Ana. Ya puedes elegirlo al vender.'),
    ).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'POST /vendedores')).toEqual({
      nombre: 'Ana',
      cedula: '40212345678',
      telefono: null,
      direccion: null,
    });

    await usuario.click(screen.getByRole('button', { name: /María/ }));
    const editar = screen.getByRole('dialog', { name: 'Editar a María' });
    expect(within(editar).getByLabelText('Cédula (opcional)')).toHaveValue('001-1234567-8');
    expect(within(editar).getByLabelText('Teléfono (opcional)')).toHaveValue('809-555-0123');
    await usuario.click(within(editar).getByRole('switch', { name: 'Atiende en la tienda' }));
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(
      await screen.findByText('Desactivamos a María: ya no sale al vender.'),
    ).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'PATCH /vendedores/ven-1')).toEqual({
      nombre: 'María',
      cedula: '00112345678',
      telefono: '8095550123',
      direccion: 'Calle Duarte #12',
      activo: false,
    });
  });
  it('sin rangos, el reporte muestra lo vendido por cada vendedor y no calcula comisión', async () => {
    apiFalsa({
      'POST /auth/refresh': () => json(200, sesionDe('DUENO')),
      'GET /reportes/resumen': () =>
        json(200, {
          desde: '2026-12-01',
          hasta: '2026-12-05',
          ventas: { cantidad: 3, total: 221333 },
          gastos: { cantidad: 0, total: 0 },
          balance: 221333,
          ventasPorMetodo: [],
          anuladas: { cantidad: 0, total: 0 },
          ganancia: null,
        }),
      'GET /reportes/vendedores': () =>
        json(200, {
          desde: '2026-12-01',
          hasta: '2026-12-05',
          modo: 'SIN_RANGOS',
          rangos: [],
          vendedores: [
            {
              vendedorId: 'ven-1',
              nombre: 'María',
              comisionPct: null,
              activo: true,
              cantidadVentas: 2,
              totalVendido: 168000,
              comision: 0,
            },
            {
              vendedorId: null,
              nombre: 'Sin vendedor',
              comisionPct: null,
              activo: true,
              cantidadVentas: 1,
              totalVendido: 53333,
              comision: 0,
            },
          ],
          totales: { cantidadVentas: 3, totalVendido: 221333, comision: 0 },
        }),
    });
    renderApp('/reportes?desde=2026-12-01&hasta=2026-12-05');

    const lista = await screen.findByRole('list', { name: 'Ventas por vendedor' });
    const [maria, sin] = within(lista).getAllByRole('listitem');
    expect(maria).toHaveTextContent('María (2 ventas)RD$ 1,680.00');
    expect(maria).toHaveTextContent('Sin comisión');
    expect(sin).toHaveTextContent('Sin vendedor (1 venta)RD$ 533.33');
    expect(sin).toHaveTextContent('Sin comisión');
    const seccion = screen.getByRole('region', { name: 'Ventas por vendedor' });
    expect(within(seccion).queryByText('Total de comisiones')).not.toBeInTheDocument();
    expect(
      within(seccion).getByRole('link', { name: 'Poner los rangos de comisión' }),
    ).toBeInTheDocument();
  });

  it('el dueño arma los rangos de comisión y ve cómo queda la tabla', async () => {
    const usuario = userEvent.setup();
    const fetch = apiFalsa({
      'POST /auth/refresh': () => json(200, sesionDe('DUENO')),
      'GET /negocio': () => json(200, NEGOCIO),
      'GET /comisiones/rangos': () => json(200, []),
      'PUT /comisiones/rangos': () =>
        json(200, [
          { desde: 0, comisionPct: 300 },
          { desde: 5000000, comisionPct: 500 },
        ]),
    });
    renderApp('/ajustes');

    await usuario.click(await screen.findByRole('link', { name: /Comisión por rangos de venta/ }));
    const desde1 = await screen.findByLabelText('Desde (RD$) del rango 1');
    expect(desde1).toHaveValue('0');
    await usuario.type(screen.getByLabelText('Comisión (%) del rango 1'), '3');
    await usuario.click(screen.getByRole('button', { name: 'Agregar rango' }));
    await usuario.type(screen.getByLabelText('Desde (RD$) del rango 2'), 'cincuenta');
    await usuario.type(screen.getByLabelText('Comisión (%) del rango 2'), '5');
    await usuario.click(screen.getByRole('button', { name: 'Guardar rangos' }));
    expect(await screen.findByText('Escribe un monto como 50000 o 50,000.00.')).toBeInTheDocument();

    await usuario.clear(screen.getByLabelText('Desde (RD$) del rango 2'));
    await usuario.type(screen.getByLabelText('Desde (RD$) del rango 2'), '50,000');
    const tabla = screen.getByRole('list', { name: 'Rangos de comisión' });
    expect(
      within(tabla)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['De RD$ 0.00 a RD$ 49,999.993 %', 'RD$ 50,000.00 o más5 %']);

    await usuario.click(screen.getByRole('button', { name: 'Guardar rangos' }));
    expect(
      await screen.findByText('Guardamos los rangos. Reportes ya calcula la comisión con ellos.'),
    ).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'PUT /comisiones/rangos')).toEqual({
      rangos: [
        { desde: 0, comisionPorcentaje: 3 },
        { desde: 5000000, comisionPorcentaje: 5 },
      ],
    });
  });

  it('con rangos, el reporte dice el rango alcanzado por cada vendedora', async () => {
    apiFalsa({
      'POST /auth/refresh': () => json(200, sesionDe('DUENO')),
      'GET /reportes/resumen': () =>
        json(200, {
          desde: '2026-12-01',
          hasta: '2026-12-31',
          ventas: { cantidad: 2, total: 6000000 },
          gastos: { cantidad: 0, total: 0 },
          balance: 6000000,
          ventasPorMetodo: [],
          anuladas: { cantidad: 0, total: 0 },
          ganancia: null,
        }),
      'GET /reportes/vendedores': () =>
        json(200, {
          desde: '2026-12-01',
          hasta: '2026-12-31',
          modo: 'RANGOS',
          rangos: [
            { desde: 0, comisionPct: 300 },
            { desde: 5000000, comisionPct: 500 },
          ],
          vendedores: [
            {
              vendedorId: 'ven-1',
              nombre: 'María',
              comisionPct: 500,
              activo: true,
              cantidadVentas: 2,
              totalVendido: 6000000,
              comision: 300000,
            },
          ],
          totales: { cantidadVentas: 2, totalVendido: 6000000, comision: 300000 },
        }),
    });
    renderApp('/reportes?desde=2026-12-01&hasta=2026-12-31');

    const lista = await screen.findByRole('list', { name: 'Ventas por vendedor' });
    expect(within(lista).getByRole('listitem')).toHaveTextContent(
      'Comisión (rango del 5 %)RD$ 3,000.00',
    );
    expect(screen.getByRole('link', { name: 'Cambiar los rangos' })).toBeInTheDocument();
  });

  it('el cajero no ve el reporte de comisiones', async () => {
    const fetch = apiFalsa({
      'POST /auth/refresh': () => json(200, sesionDe('CAJERO')),
    });
    renderApp('/reportes');
    expect(await screen.findByRole('heading', { name: 'Reportes' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Ventas por vendedor' })).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/reportes/vendedores'),
      expect.anything(),
    );
  });

  it('desde Más se cierra la sesión para cambiar de usuario', async () => {
    const usuario = userEvent.setup();
    apiFalsa({
      'POST /auth/refresh': () => json(200, sesionDe('CAJERO')),
      'POST /auth/logout': () => new Response(null, { status: 204 }),
    });
    renderApp('/mas');

    const main = await screen.findByRole('main');
    expect(within(main).getByText(/Entraste como/)).toHaveTextContent(/\(Vendedor\/a\)/);
    await usuario.click(
      within(main).getByRole('button', { name: 'Cerrar sesión / cambiar usuario' }),
    );
    expect(await screen.findByText('Entra a tu negocio')).toBeInTheDocument();
  });
});
