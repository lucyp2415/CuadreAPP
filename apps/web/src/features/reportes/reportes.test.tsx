import {
  diaEnRD,
  type ListaGastos,
  type ListaVentas,
  type ProductosTop,
  type ResumenReporte,
  sumarDias,
  type VentasPorDia,
} from '@cuadre/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiFalsa,
  json,
  NEGOCIO,
  reiniciarSesion,
  renderApp,
  sesionDe,
} from '../../test/api-falsa';

const hoy = diaEnRD();

/** URL de una llamada al fetch falso, como texto. */
function urlDe(url: string | URL | Request | undefined): string {
  if (url === undefined) return '';
  return typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
}

function resumen(rol: 'DUENO' | 'CAJERO', balance = 52000): ResumenReporte {
  return {
    desde: hoy,
    hasta: hoy,
    ventas: { cantidad: 3, total: 62000 },
    gastos: { cantidad: 2, total: 10000 },
    balance,
    ventasPorMetodo: [
      { metodo: 'EFECTIVO', cantidad: 2, total: 35000 },
      { metodo: 'TARJETA', cantidad: 1, total: 27000 },
    ],
    anuladas: { cantidad: 1, total: 50000 },
    ganancia:
      rol === 'DUENO'
        ? {
            ventasSinItbis: 62000,
            costoVendido: 18000,
            gastos: 10000,
            ganancia: 34000,
            unidadesSinCosto: 2,
          }
        : null,
  };
}

const VENTAS: ListaVentas = {
  ventas: [
    {
      id: 'v-1',
      numero: 7,
      creadaEn: new Date().toISOString(),
      metodoPago: 'EFECTIVO',
      pagos: [{ metodo: 'EFECTIVO', monto: 35000 }],
      subtotal: 35000,
      itbis: 0,
      descuento: 0,
      descuentoPct: 0,
      total: 35000,
      recibido: 35000,
      devuelta: 0,
      estado: 'COMPLETADA',
      motivoAnulacion: null,
      usuario: { id: 'usr-1', nombre: 'Rosa' },
      cliente: null,
      vendedor: null,
      lineas: 1,
    },
  ],
  resumen: { cantidad: 1, total: 35000, anuladas: 0 },
};

function api(rol: 'DUENO' | 'CAJERO', extra = {}) {
  return apiFalsa({
    'POST /auth/refresh': () => json(200, sesionDe(rol)),
    'GET /negocio': () => json(200, NEGOCIO),
    'GET /reportes/resumen': () => json(200, resumen(rol)),
    'GET /reportes/ventas-por-dia': (_: RequestInit | undefined, url: URL) => {
      const desde = url.searchParams.get('desde') ?? hoy;
      return json(200, {
        dias: [
          { dia: desde, ventas: 0, cantidadVentas: 0, gastos: 2500 },
          { dia: hoy, ventas: 62000, cantidadVentas: 3, gastos: 7500 },
        ],
      } satisfies VentasPorDia);
    },
    'GET /reportes/productos-top': () =>
      json(200, {
        productos: [
          { productoId: 'p1', nombre: 'Refresco', cantidad: 6, total: 30000 },
          { productoId: 'p2', nombre: 'Salami', cantidad: 1, total: 20000 },
        ],
      } satisfies ProductosTop),
    'GET /ventas': () => json(200, VENTAS),
    'GET /gastos': () =>
      json(200, { gastos: [], resumen: { cantidad: 0, total: 0 } } satisfies ListaGastos),
    'GET /caja/actual': () => json(200, { caja: null }),
    ...extra,
  });
}

describe('Inicio y reportes', () => {
  beforeEach(() => {
    reiniciarSesion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('Inicio muestra al dueño el balance de hoy con signo, ventas, gastos, la caja y lo último', async () => {
    api('DUENO', { 'GET /reportes/resumen': () => json(200, resumen('DUENO', -3000)) });
    renderApp('/');

    const balance = await screen.findByRole('region', { name: 'Balance de hoy' });
    expect(await within(balance).findByText('−RD$ 30.00')).toBeInTheDocument();
    expect(screen.getByText('3 ventas')).toBeInTheDocument();
    expect(screen.getByText('2 gastos')).toBeInTheDocument();
    // Con la caja cerrada, el turno se abre desde Inicio.
    expect(
      await screen.findByRole('heading', { name: 'La caja está cerrada' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir caja con RD$ 0.00' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Nueva venta' })).toHaveAttribute('href', '/vender');
    expect(screen.getByRole('link', { name: 'Nuevo gasto' })).toHaveAttribute(
      'href',
      '/gastos/nuevo',
    );
    const ultimos = await screen.findByRole('list', { name: 'Últimos movimientos' });
    expect(within(ultimos).getByText('Venta #10007')).toBeInTheDocument();
  });

  it('al cajero, Inicio le muestra lo vendido hoy y nada de gastos', async () => {
    const fetch = api('CAJERO');
    renderApp('/');

    const vendido = await screen.findByRole('link', { name: 'Ventas de hoy' });
    expect(await within(vendido).findByText('RD$ 620.00')).toBeInTheDocument();
    expect(vendido).toHaveTextContent('3 ventas');
    expect(screen.queryByRole('region', { name: 'Balance de hoy' })).not.toBeInTheDocument();
    expect(screen.queryByText('2 gastos')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Nuevo gasto' })).not.toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Últimos movimientos' })).toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => urlDe(url).includes('/gastos'))).toBe(false);
  });

  it('el dueño ve la ganancia estimada y las cifras del rango', async () => {
    const fetch = api('DUENO');
    renderApp('/reportes');

    const ganancia = await screen.findByRole('region', { name: 'Ganancia estimada' });
    expect(ganancia).toHaveTextContent('+RD$ 340.00');
    expect(ganancia).toHaveTextContent('2 unidades vendidas no tienen costo');
    expect(screen.getByText('+RD$ 520.00')).toBeInTheDocument();
    expect(screen.getByText(/No cuenta 1 venta anulada/)).toBeInTheDocument();

    const metodos = screen.getByRole('list', { name: 'Ventas por método de pago' });
    expect(within(metodos).getAllByRole('listitem')[0]).toHaveTextContent(
      'Efectivo (2 ventas)RD$ 350.00',
    );
    const productos = await screen.findByRole('list', { name: 'Productos más vendidos' });
    expect(within(productos).getAllByRole('listitem')[0]).toHaveTextContent(
      '1. Refresco6 unidades',
    );
    // La tabla del gráfico tiene los valores con signo.
    expect(screen.getByRole('table')).toHaveTextContent('+ RD$ 620.00');
    const llamada = fetch.mock.calls.find(([url]) => urlDe(url).includes('/reportes/resumen'));
    expect(urlDe(llamada?.[0])).toContain(`desde=${hoy}&hasta=${hoy}`);
  });

  it('el cajero no ve la ganancia; los atajos cambian el rango', async () => {
    const usuario = userEvent.setup();
    const fetch = api('CAJERO');
    renderApp('/reportes');

    // El cajero ve lo vendido, sin gastos ni balance.
    const vendido = await screen.findByText('Total vendido');
    await waitFor(() => {
      expect(vendido.nextSibling).toHaveTextContent('RD$ 620.00');
    });
    expect(screen.queryByText(/Balance/)).not.toBeInTheDocument();
    expect(screen.queryByText('2 gastos')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Ganancia estimada' })).not.toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: '7 días' }));
    expect(screen.getByLabelText('Desde')).toHaveValue(sumarDias(hoy, -6));
    expect(
      fetch.mock.calls.some(([url]) =>
        urlDe(url).includes(`/reportes/ventas-por-dia?desde=${sumarDias(hoy, -6)}&hasta=${hoy}`),
      ),
    ).toBe(true);
  });
});
