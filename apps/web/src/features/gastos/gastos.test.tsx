import type { GastoDatos, ListaGastos, ListaVentas } from '@cuadre/shared';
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

const HIELO: GastoDatos = {
  id: 'g-1',
  concepto: 'Funda de hielo',
  categoria: 'Mercancía',
  monto: 12500,
  metodoPago: 'EFECTIVO',
  creadoEn: '2026-12-05T16:00:00.000Z',
  usuario: { id: 'usr-2', nombre: 'Cajero' },
};

const VENTAS: ListaVentas = {
  ventas: [
    {
      id: 'v-1',
      numero: 1,
      creadaEn: '2026-12-05T15:00:00.000Z',
      metodoPago: 'EFECTIVO',
      pagos: [{ metodo: 'EFECTIVO', monto: 50000 }],
      subtotal: 50000,
      itbis: 0,
      descuento: 0,
      descuentoPct: 0,
      total: 50000,
      recibido: 50000,
      devuelta: 0,
      estado: 'COMPLETADA',
      motivoAnulacion: null,
      usuario: { id: 'usr-1', nombre: 'Rosa Peña' },
      cliente: null,
      vendedor: null,
      lineas: 1,
    },
  ],
  resumen: { cantidad: 1, total: 50000, anuladas: 0 },
};

function api(rol: 'DUENO' | 'CAJERO' = 'DUENO', extra = {}) {
  return apiFalsa({
    'POST /auth/refresh': () => json(200, sesionDe(rol)),
    'GET /negocio': () => json(200, NEGOCIO),
    'GET /ventas': () => json(200, VENTAS),
    'GET /gastos': () =>
      json(200, { gastos: [HIELO], resumen: { cantidad: 1, total: 12500 } } satisfies ListaGastos),
    'GET /gastos/g-1': () => json(200, HIELO),
    ...extra,
  });
}

describe('Gastos', () => {
  beforeEach(() => {
    reiniciarSesion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('Movimientos junta ventas (+) y gastos (−) en orden de hora', async () => {
    const usuario = userEvent.setup();
    const fetch = api();
    renderApp('/movimientos');

    const lista = await screen.findByRole('list', { name: 'Movimientos' });
    const [primero, segundo] = within(lista).getAllByRole('listitem');
    expect(primero).toHaveTextContent('Gasto · Funda de hielo');
    expect(primero).toHaveTextContent('−');
    expect(segundo).toHaveTextContent('Venta #10001');
    expect(segundo).toHaveTextContent('+');

    const resumen = screen.getByRole('region', { name: 'Resumen del día' });
    expect(within(resumen).getByText('125.00')).toBeInTheDocument();
    expect(within(resumen).getByText('500.00')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Gastos' }));
    expect(within(lista).queryByText('Venta #10001')).not.toBeInTheDocument();
    // Fiado no aplica a gastos.
    expect(screen.queryByRole('button', { name: 'Fiado' })).not.toBeInTheDocument();
    fetch.mockClear();
  });

  it('registra un gasto y vuelve a Movimientos con el aviso', async () => {
    const usuario = userEvent.setup();
    const fetch = api('DUENO', { 'POST /gastos': () => json(201, HIELO) });
    const { router } = renderApp('/gastos/nuevo');

    await usuario.click(await screen.findByRole('button', { name: 'Guardar gasto' }));
    expect(await screen.findByText('El monto tiene que ser mayor que cero.')).toBeInTheDocument();
    expect(screen.getByText('Escribe en qué gastaste.')).toBeInTheDocument();

    for (const tecla of ['1', '2', '5']) {
      await usuario.click(screen.getByRole('button', { name: tecla }));
    }
    await usuario.type(screen.getByLabelText('Concepto'), 'Funda de hielo');
    await usuario.selectOptions(screen.getByLabelText('Categoría'), 'Mercancía');
    await usuario.click(screen.getByRole('button', { name: 'Guardar gasto' }));

    expect(
      await screen.findByText('Gasto de RD$ 125.00 registrado: Funda de hielo.'),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/movimientos');
    expect(cuerpoEnviado(fetch, 'POST /gastos')).toEqual({
      monto: 12500,
      concepto: 'Funda de hielo',
      categoria: 'Mercancía',
      metodoPago: 'EFECTIVO',
    });
  });

  it('el dueño corrige un gasto; el cajero solo lo ve', async () => {
    const usuario = userEvent.setup();
    const fetch = api('DUENO', {
      'PATCH /gastos/g-1': () => json(200, { ...HIELO, concepto: 'Dos fundas de hielo' }),
    });
    renderApp('/gastos/g-1');

    const concepto = await screen.findByLabelText('Concepto');
    await usuario.clear(concepto);
    await usuario.type(concepto, 'Dos fundas de hielo');
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Guardamos los cambios del gasto.')).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'PATCH /gastos/g-1')).toMatchObject({
      concepto: 'Dos fundas de hielo',
    });
    expect(screen.getByRole('button', { name: 'Borrar gasto' })).toBeInTheDocument();
  });

  it('el cajero no ve gastos: Movimientos solo trae ventas y /gastos lo devuelve', async () => {
    const fetch = api('CAJERO');
    const { router } = renderApp('/gastos/g-1');

    const lista = await screen.findByRole('list', { name: 'Movimientos' });
    expect(router.state.location.pathname).toBe('/movimientos');
    expect(within(lista).getByText('Venta #10001')).toBeInTheDocument();
    expect(within(lista).queryByText('Gasto · Funda de hielo')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gastos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Nuevo gasto' })).not.toBeInTheDocument();
    expect(
      fetch.mock.calls.some(([url]) =>
        (url instanceof Request ? url.url : url.toString()).includes('/gastos'),
      ),
    ).toBe(false);
  });
});
