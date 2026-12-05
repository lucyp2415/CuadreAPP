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

const MARIA = { id: 'ven-1', nombre: 'María', comisionPct: 500, activo: true };

describe('Vendedores', () => {
  beforeEach(() => {
    reiniciarSesion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('el dueño llega desde Ajustes, agrega una vendedora con su comisión y la edita', async () => {
    const usuario = userEvent.setup();
    let lista = [MARIA];
    const fetch = apiFalsa({
      'POST /auth/refresh': () => json(200, sesionDe('DUENO')),
      'GET /negocio': () => json(200, NEGOCIO),
      'GET /vendedores': () => json(200, lista),
      'POST /vendedores': () => {
        const ana = { id: 'ven-2', nombre: 'Ana', comisionPct: 250, activo: true };
        lista = [...lista, ana];
        return json(201, ana);
      },
      'PATCH /vendedores/ven-1': () => json(200, { ...MARIA, activo: false }),
    });
    renderApp('/ajustes');

    await usuario.click(await screen.findByRole('link', { name: /Vendedores y comisiones/ }));
    expect(await screen.findByText('Comisión 5 %')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Agregar' }));
    const hoja = screen.getByRole('dialog', { name: 'Agregar vendedor' });
    await usuario.type(within(hoja).getByLabelText('Nombre'), 'Ana');
    await usuario.type(within(hoja).getByLabelText('Comisión (%)'), '150');
    await usuario.click(screen.getByRole('button', { name: 'Agregar vendedor' }));
    expect(
      await within(hoja).findByText('La comisión no puede pasar de 100 %.'),
    ).toBeInTheDocument();

    await usuario.clear(within(hoja).getByLabelText('Comisión (%)'));
    await usuario.type(within(hoja).getByLabelText('Comisión (%)'), '2,5');
    await usuario.click(screen.getByRole('button', { name: 'Agregar vendedor' }));
    expect(
      await screen.findByText('Agregamos a Ana. Ya puedes elegirlo al vender.'),
    ).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'POST /vendedores')).toEqual({
      nombre: 'Ana',
      comisionPorcentaje: 2.5,
    });

    await usuario.click(screen.getByRole('button', { name: /María/ }));
    const editar = screen.getByRole('dialog', { name: 'Editar a María' });
    expect(within(editar).getByLabelText('Comisión (%)')).toHaveValue('5');
    await usuario.click(within(editar).getByRole('switch', { name: 'Atiende en la tienda' }));
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(
      await screen.findByText('Desactivamos a María: ya no sale al vender.'),
    ).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'PATCH /vendedores/ven-1')).toEqual({
      nombre: 'María',
      comisionPorcentaje: 5,
      activo: false,
    });
  });

  it('el reporte muestra lo vendido y la comisión de cada vendedor', async () => {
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
          vendedores: [
            {
              vendedorId: 'ven-1',
              nombre: 'María',
              comisionPct: 500,
              activo: true,
              cantidadVentas: 2,
              totalVendido: 168000,
              comision: 8400,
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
          totales: { cantidadVentas: 3, totalVendido: 221333, comision: 8400 },
        }),
    });
    renderApp('/reportes?desde=2026-12-01&hasta=2026-12-05');

    const lista = await screen.findByRole('list', { name: 'Ventas por vendedor' });
    const [maria, sin] = within(lista).getAllByRole('listitem');
    expect(maria).toHaveTextContent('María (2 ventas)RD$ 1,680.00');
    expect(maria).toHaveTextContent('Comisión (5 %)RD$ 84.00');
    expect(sin).toHaveTextContent('Sin vendedor (1 venta)RD$ 533.33');
    expect(sin).toHaveTextContent('Sin comisión');
    const seccion = screen.getByRole('region', { name: 'Ventas por vendedor' });
    expect(within(seccion).getByText('Total de comisiones').nextSibling).toHaveTextContent(
      'RD$ 84.00',
    );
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
    expect(within(main).getByText(/Entraste como/)).toHaveTextContent(/\(Cajero\)/);
    await usuario.click(
      within(main).getByRole('button', { name: 'Cerrar sesión / cambiar usuario' }),
    );
    expect(await screen.findByText('Entra a tu negocio')).toBeInTheDocument();
  });
});
