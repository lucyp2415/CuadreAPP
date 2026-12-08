import type { ListaVentas, Pagina, ProductoDatos, VentaDatos } from '@cuadre/shared';
import { screen, waitFor, within } from '@testing-library/react';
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
import { useCarrito } from './carrito';

function producto(datos: Partial<ProductoDatos> = {}): ProductoDatos {
  return {
    id: 'prod-1',
    nombre: 'Refresco Rojo',
    codigo: null,
    categoria: null,
    precio: 5900,
    costo: null,
    itbis: 18,
    existencias: 10,
    imagenUrl: null,
    activo: true,
    ...datos,
  };
}

const REFRESCO = producto();
const ARROZ = producto({
  id: 'prod-2',
  nombre: 'Arroz Libra',
  precio: 3250,
  itbis: 0,
  existencias: 1,
});

function pagina(items: ProductoDatos[]): Pagina<ProductoDatos> {
  return { items, total: items.length, pagina: 1, porPagina: 30 };
}

const VENTA: VentaDatos = {
  id: 'venta-1',
  numero: 7,
  creadaEn: '2026-12-04T18:30:00.000Z',
  metodoPago: 'EFECTIVO',
  pagos: [{ metodo: 'EFECTIVO', monto: 15050 }],
  subtotal: 13250,
  itbis: 1800,
  descuento: 0,
  descuentoPct: 0,
  total: 15050,
  recibido: 20000,
  devuelta: 4950,
  estado: 'COMPLETADA',
  motivoAnulacion: null,
  usuario: { id: 'usr-1', nombre: 'Rosa Peña' },
  cliente: null,
  vendedor: null,
  items: [
    {
      id: 'i1',
      productoId: 'prod-1',
      nombre: 'Refresco Rojo',
      cantidad: 2,
      precioUnit: 5900,
      precioLista: null,
      itbis: 1800,
      total: 11800,
    },
    {
      id: 'i2',
      productoId: 'prod-2',
      nombre: 'Arroz Libra',
      cantidad: 1,
      precioUnit: 3250,
      precioLista: null,
      itbis: 0,
      total: 3250,
    },
  ],
};

function apiVentas(rol: 'DUENO' | 'CAJERO' = 'DUENO', extra = {}, negocio = NEGOCIO) {
  return apiFalsa({
    'POST /auth/refresh': () => json(200, { ...sesionDe(rol), negocio }),
    'GET /negocio': () => json(200, negocio),
    'GET /categorias': () => json(200, []),
    'GET /productos': () => json(200, pagina([REFRESCO, ARROZ])),
    'POST /ventas': () => json(201, VENTA),
    'GET /ventas/venta-1': () => json(200, VENTA),
    // Caja abierta: solo importa que no sea null.
    'GET /caja/actual': () => json(200, { caja: { id: 'caja-1' } }),
    ...extra,
  });
}

describe('Vender', () => {
  beforeEach(() => {
    reiniciarSesion();
    useCarrito.getState().vaciar();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('arma el carrito, cobra en efectivo con devuelta y muestra el ticket', async () => {
    const usuario = userEvent.setup();
    const fetch = apiVentas();
    const { router } = renderApp('/vender');

    const productos = await screen.findByRole('list', { name: 'Productos' });
    await usuario.click(within(productos).getByRole('button', { name: /Refresco Rojo/ }));
    await usuario.click(within(productos).getByRole('button', { name: /Refresco Rojo/ }));
    await usuario.click(within(productos).getByRole('button', { name: /Arroz Libra/ }));
    expect(within(productos).getByLabelText('2 en el carrito')).toBeInTheDocument();

    // 2 × 59.00 + 32.50 (precios con ITBIS incluido).
    await usuario.click(screen.getByRole('button', { name: 'Cobrar RD$ 150.50' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/vender/cobro');
    });

    await usuario.click(screen.getByRole('button', { name: 'RD$ 200.00' }));
    expect(screen.getByText('RD$ 49.50')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Confirmar venta RD$ 150.50' }));

    expect(await screen.findByRole('heading', { name: '¡Venta registrada!' })).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'POST /ventas')).toEqual({
      items: [
        { productoId: 'prod-1', cantidad: 2 },
        { productoId: 'prod-2', cantidad: 1 },
      ],
      metodoPago: 'EFECTIVO',
      recibido: 20000,
    });

    const ticket = screen.getByRole('article', { name: 'Ticket de la venta #10007' });
    expect(within(ticket).getByText('RD$ 18.00')).toBeInTheDocument();
    expect(within(ticket).getByText('RD$ 150.50')).toBeInTheDocument();
    expect(within(ticket).getByText('RD$ 49.50')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Compartir por WhatsApp' })).toBeEnabled();
    expect(useCarrito.getState().lineas).toEqual([]);
  });

  it('el cajero cambia el precio de una línea y la venta lo envía', async () => {
    const usuario = userEvent.setup();
    const fetch = apiVentas('CAJERO');
    renderApp('/vender');

    const productos = await screen.findByRole('list', { name: 'Productos' });
    await usuario.click(within(productos).getByRole('button', { name: /Refresco Rojo/ }));
    await usuario.click(within(productos).getByRole('button', { name: /Refresco Rojo/ }));
    await usuario.click(screen.getByRole('button', { name: /Carrito \(2\)/ }));
    const hoja = screen.getByRole('dialog', { name: /Carrito/ });
    await usuario.click(
      within(hoja).getByRole('button', { name: 'Cambiar precio de Refresco Rojo' }),
    );
    await usuario.click(within(hoja).getByRole('button', { name: '5' }));
    await usuario.click(within(hoja).getByRole('button', { name: '0' }));
    await usuario.click(within(hoja).getByRole('button', { name: 'Usar RD$ 50.00 c/u' }));

    expect(within(hoja).getByText('Precio especial · normal RD$ 59.00')).toBeInTheDocument();
    await usuario.click(within(hoja).getByRole('button', { name: 'Cobrar RD$ 100.00' }));
    await usuario.click(await screen.findByRole('radio', { name: 'Tarjeta' }));
    await usuario.click(screen.getByRole('button', { name: 'Confirmar venta RD$ 100.00' }));

    await screen.findByRole('heading', { name: '¡Venta registrada!' });
    expect(cuerpoEnviado(fetch, 'POST /ventas')).toEqual({
      items: [{ productoId: 'prod-1', cantidad: 2, precioUnit: 5000 }],
      metodoPago: 'TARJETA',
      recibido: null,
    });
  });

  it('agrega una venta libre y cobra con tarjeta sin devuelta', async () => {
    const usuario = userEvent.setup();
    const fetch = apiVentas('CAJERO');
    renderApp('/vender');

    await usuario.click(await screen.findByRole('button', { name: 'Venta libre' }));
    const hoja = screen.getByRole('dialog', { name: 'Venta libre' });
    await usuario.click(within(hoja).getByRole('button', { name: '2' }));
    await usuario.click(within(hoja).getByRole('button', { name: '5' }));
    await usuario.click(within(hoja).getByRole('button', { name: 'Agregar RD$ 25.00' }));

    await usuario.click(screen.getByRole('button', { name: 'Cobrar RD$ 25.00' }));
    await usuario.click(await screen.findByRole('radio', { name: 'Tarjeta' }));
    expect(screen.queryByText('Devuelta')).not.toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Confirmar venta RD$ 25.00' }));

    await screen.findByRole('heading', { name: '¡Venta registrada!' });
    expect(cuerpoEnviado(fetch, 'POST /ventas')).toEqual({
      items: [{ nombre: 'Venta libre', precioUnit: 2500, itbis: 0, cantidad: 1 }],
      metodoPago: 'TARJETA',
      recibido: null,
    });
    // El cajero no anula.
    expect(screen.queryByRole('button', { name: 'Anular venta' })).not.toBeInTheDocument();
  });

  it('en escritorio el carrito queda al lado de los productos, sin ventana emergente', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query === '(min-width: 1024px)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    const usuario = userEvent.setup();
    apiVentas();
    const { router } = renderApp('/vender');

    const carrito = await screen.findByRole('complementary', { name: 'Carrito' });
    expect(carrito).toHaveTextContent('El carrito está vacío');
    const productos = await screen.findByRole('list', { name: 'Productos' });
    await usuario.click(within(productos).getByRole('button', { name: /Refresco Rojo/ }));
    await usuario.click(within(productos).getByRole('button', { name: /Arroz Libra/ }));

    const lineas = within(carrito).getByRole('list', { name: 'Productos en el carrito' });
    expect(within(lineas).getAllByRole('listitem')).toHaveLength(2);
    await usuario.click(
      within(carrito).getByRole('button', { name: 'Agregar uno de Arroz Libra' }),
    );
    expect(within(carrito).getByText('Carrito · 3 artículos')).toBeInTheDocument();
    // Ni barra de abajo ni botón para abrir el carrito.
    expect(screen.queryByRole('button', { name: /^Carrito \(/ })).not.toBeInTheDocument();

    await usuario.click(within(carrito).getByRole('button', { name: 'Cobrar RD$ 124.00' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/vender/cobro');
    });
  });

  it('cobra un pago combinado repartido entre efectivo y transferencia', async () => {
    const usuario = userEvent.setup();
    const combinada = {
      ...VENTA,
      metodoPago: 'MIXTO' as const,
      pagos: [
        { metodo: 'EFECTIVO' as const, monto: 10000 },
        { metodo: 'TRANSFERENCIA' as const, monto: 5050 },
      ],
      recibido: 10000,
      devuelta: 0,
    };
    // El ticket vuelve a leer la venta: tiene que ser la misma combinada (si no, depende de qué
    // respuesta llegue primero).
    const fetch = apiVentas('CAJERO', {
      'POST /ventas': () => json(201, combinada),
      'GET /ventas/venta-1': () => json(200, combinada),
    });
    renderApp('/vender');

    const productos = await screen.findByRole('list', { name: 'Productos' });
    await usuario.click(within(productos).getByRole('button', { name: /Refresco Rojo/ }));
    await usuario.click(within(productos).getByRole('button', { name: /Refresco Rojo/ }));
    await usuario.click(within(productos).getByRole('button', { name: /Arroz Libra/ }));
    await usuario.click(screen.getByRole('button', { name: 'Cobrar RD$ 150.50' }));
    await usuario.click(await screen.findByRole('radio', { name: /Combinado/ }));

    const reparto = screen.getByRole('region', { name: 'Reparto del pago' });
    const confirmar = screen.getByRole('button', { name: 'Confirmar venta RD$ 150.50' });
    // Al elegir Combinado ya se puede escribir el monto con el teclado, sin tocar la casilla.
    const monto = within(reparto).getByRole('group', { name: 'Monto en efectivo' });
    expect(within(monto).getByRole('status')).toHaveFocus();
    await usuario.keyboard('100');
    expect(within(reparto).getByText('Faltan RD$ 50.50 por repartir')).toBeInTheDocument();
    expect(confirmar).toBeDisabled();
    await usuario.click(within(reparto).getByRole('button', { name: /^Transferencia/ }));
    // Al cambiar de método, la casilla nueva también toma el teclado.
    expect(
      within(within(reparto).getByRole('group', { name: 'Monto en transferencia' })).getByRole(
        'status',
      ),
    ).toHaveFocus();
    await usuario.click(
      within(reparto).getByRole('button', { name: /Poner lo que falta en transferencia/ }),
    );
    expect(within(reparto).getByText('Cuadra: RD$ 150.50 repartidos')).toBeInTheDocument();
    await usuario.click(confirmar);

    await screen.findByRole('heading', { name: '¡Venta registrada!' });
    expect(cuerpoEnviado(fetch, 'POST /ventas')).toEqual({
      items: [
        { productoId: 'prod-1', cantidad: 2 },
        { productoId: 'prod-2', cantidad: 1 },
      ],
      metodoPago: 'MIXTO',
      recibido: null,
      pagos: [
        { metodo: 'EFECTIVO', monto: 10000 },
        { metodo: 'TRANSFERENCIA', monto: 5050 },
      ],
    });
    // El ticket dice "Combinado" y cada parte.
    const ticket = screen.getByRole('article', { name: 'Ticket de la venta #10007' });
    expect(ticket).toHaveTextContent('Método de pagoCombinado');
    expect(ticket).toHaveTextContent('TransferenciaRD$ 50.50');
  });

  it('con el fiado apagado, el cobro no ofrece fiado', async () => {
    const usuario = userEvent.setup();
    apiVentas('CAJERO', {}, { ...NEGOCIO, usaFiado: false });
    renderApp('/vender');

    const productos = await screen.findByRole('list', { name: 'Productos' });
    await usuario.click(within(productos).getByRole('button', { name: /Refresco Rojo/ }));
    await usuario.click(screen.getByRole('button', { name: /^Cobrar/ }));

    expect(await screen.findByRole('radio', { name: /Efectivo/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Combinado/ })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Fiado/ })).not.toBeInTheDocument();
  });

  it('aplica un descuento escribiendo el porcentaje', async () => {
    const usuario = userEvent.setup();
    const fetch = apiVentas('CAJERO');
    renderApp('/vender');

    await usuario.click(await screen.findByRole('button', { name: 'Venta libre' }));
    const hoja = screen.getByRole('dialog', { name: 'Venta libre' });
    for (const tecla of ['1', '0', '0']) {
      await usuario.click(within(hoja).getByRole('button', { name: tecla }));
    }
    await usuario.click(within(hoja).getByRole('button', { name: 'Agregar RD$ 100.00' }));
    await usuario.click(screen.getByRole('button', { name: 'Cobrar RD$ 100.00' }));

    await usuario.click(await screen.findByRole('button', { name: 'Agregar descuento' }));
    const campo = screen.getByLabelText('Descuento (%)');
    await usuario.type(campo, '150');
    expect(screen.getByText('El descuento no puede pasar de 100 %.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Confirmar venta/ })).toBeDisabled();

    await usuario.clear(campo);
    await usuario.type(campo, '12.5');
    expect(screen.getByText('Le rebajas RD$ 12.50 antes del ITBIS.')).toBeInTheDocument();
    await usuario.click(screen.getByRole('radio', { name: 'Tarjeta' }));
    await usuario.click(screen.getByRole('button', { name: 'Confirmar venta RD$ 87.50' }));

    await screen.findByRole('heading', { name: '¡Venta registrada!' });
    expect(cuerpoEnviado(fetch, 'POST /ventas')).toEqual({
      items: [{ nombre: 'Venta libre', precioUnit: 10000, itbis: 0, cantidad: 1 }],
      metodoPago: 'TARJETA',
      recibido: null,
      descuentoPorcentaje: 12.5,
    });
  });

  it('con vendedores, exige elegir quién atendió y lo envía con la venta', async () => {
    const usuario = userEvent.setup();
    const fetch = apiVentas('CAJERO', {
      'GET /vendedores': () =>
        json(200, [
          {
            id: 'ven-1',
            nombre: 'María',
            cedula: null,
            telefono: null,
            direccion: null,
            activo: true,
          },
          {
            id: 'ven-2',
            nombre: 'Ana',
            cedula: null,
            telefono: null,
            direccion: null,
            activo: true,
          },
        ]),
    });
    renderApp('/vender');

    const productos = await screen.findByRole('list', { name: 'Productos' });
    await usuario.click(within(productos).getByRole('button', { name: /Refresco Rojo/ }));
    await usuario.click(screen.getByRole('button', { name: 'Cobrar RD$ 59.00' }));

    const quien = await screen.findByRole('group', { name: '¿Quién atendió?' });
    expect(screen.getByText('Elige quién atendió para poder confirmar.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Confirmar venta/ })).toBeDisabled();
    // Junto al botón también dice por qué no deja confirmar.
    expect(screen.getByText('Para confirmar, elige arriba quién atendió.')).toBeInTheDocument();

    await usuario.click(within(quien).getByRole('radio', { name: 'Ana' }));
    expect(
      screen.queryByText('Para confirmar, elige arriba quién atendió.'),
    ).not.toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Confirmar venta RD$ 59.00' }));

    await screen.findByRole('heading', { name: '¡Venta registrada!' });
    expect(cuerpoEnviado(fetch, 'POST /ventas')).toEqual({
      items: [{ productoId: 'prod-1', cantidad: 1 }],
      metodoPago: 'EFECTIVO',
      recibido: 5900,
      vendedorId: 'ven-2',
    });
  });

  it('con la caja cerrada avisa y no deja cobrar', async () => {
    const usuario = userEvent.setup();
    apiVentas('CAJERO', { 'GET /caja/actual': () => json(200, { caja: null }) });
    renderApp('/vender');

    expect(
      await screen.findByText('La caja está cerrada. Ábrela para poder vender.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir caja' })).toHaveAttribute('href', '/caja');
    await usuario.click(await screen.findByRole('button', { name: /Refresco/ }));
    expect(screen.getByRole('button', { name: /^Cobrar/ })).toBeDisabled();
  });

  it('sin permiso para vender sin existencias, no deja pasar de lo que hay', async () => {
    const usuario = userEvent.setup();
    apiVentas('DUENO', {}, { ...NEGOCIO, permitirVentaSinStock: false });
    renderApp('/vender');

    const productos = await screen.findByRole('list', { name: 'Productos' });
    await usuario.click(within(productos).getByRole('button', { name: /Arroz Libra/ }));
    await usuario.click(within(productos).getByRole('button', { name: /Arroz Libra/ }));
    expect(screen.getByText('Solo hay 1 de Arroz Libra.')).toBeInTheDocument();
    expect(within(productos).getByLabelText('1 en el carrito')).toBeInTheDocument();
  });

  it('muestra el error del servidor y deja el carrito como estaba', async () => {
    const usuario = userEvent.setup();
    apiVentas('DUENO', {
      'POST /ventas': () =>
        json(409, {
          statusCode: 409,
          code: 'SIN_EXISTENCIAS',
          message: 'No hay suficiente Refresco Rojo: quedan 0.',
        }),
    });
    renderApp('/vender');

    const productos = await screen.findByRole('list', { name: 'Productos' });
    await usuario.click(within(productos).getByRole('button', { name: /Refresco Rojo/ }));
    await usuario.click(screen.getByRole('button', { name: 'Cobrar RD$ 59.00' }));
    await usuario.click(await screen.findByRole('button', { name: 'Confirmar venta RD$ 59.00' }));

    expect(
      await screen.findByText('No hay suficiente Refresco Rojo: quedan 0.'),
    ).toBeInTheDocument();
    expect(useCarrito.getState().lineas).toHaveLength(1);
  });
});

describe('Movimientos y anulación', () => {
  beforeEach(() => {
    reiniciarSesion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lista las ventas del día con el resumen y entra al detalle', async () => {
    const usuario = userEvent.setup();
    const { items: _items, ...resumen } = VENTA;
    const lista: ListaVentas = {
      ventas: [{ ...resumen, lineas: 2 }],
      resumen: { cantidad: 1, total: 15050, anuladas: 0 },
    };
    const fetch = apiVentas('DUENO', {
      'GET /ventas': () => json(200, lista),
      'GET /gastos': () => json(200, { gastos: [], resumen: { cantidad: 0, total: 0 } }),
    });
    const { router } = renderApp('/movimientos');

    const resumenDia = await screen.findByRole('region', { name: 'Resumen del día' });
    expect(within(resumenDia).getByText('150.50')).toBeInTheDocument();
    expect(within(resumenDia).getByText('+')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Tarjeta' }));
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('metodo=TARJETA'),
        expect.anything(),
      );
    });

    await usuario.click(screen.getByRole('link', { name: /Venta #10007/ }));
    expect(router.state.location.pathname).toBe('/ventas/venta-1');
    expect(await screen.findByRole('heading', { name: 'Venta #10007' })).toBeInTheDocument();
  });

  it('el dueño anula con motivo', async () => {
    const usuario = userEvent.setup();
    const fetch = apiVentas('DUENO', {
      'POST /ventas/venta-1/anular': () =>
        json(200, { ...VENTA, estado: 'ANULADA', motivoAnulacion: 'Devolvió el refresco' }),
    });
    renderApp('/ventas/venta-1');

    await usuario.click(await screen.findByRole('button', { name: 'Anular venta' }));
    const hoja = screen.getByRole('dialog', { name: 'Anular venta' });
    await usuario.click(within(hoja).getByRole('button', { name: 'Anular venta' }));
    expect(within(hoja).getByText('Escribe por qué anulas la venta.')).toBeInTheDocument();

    await usuario.type(within(hoja).getByLabelText('Motivo'), 'Devolvió el refresco');
    await usuario.click(within(hoja).getByRole('button', { name: 'Anular venta' }));

    expect(await screen.findByText('VENTA ANULADA')).toBeInTheDocument();
    expect(screen.getByText('Anulada. Motivo: Devolvió el refresco')).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'POST /ventas/venta-1/anular')).toEqual({
      motivo: 'Devolvió el refresco',
    });
  });
});

describe('Compartir el ticket', () => {
  beforeEach(() => {
    reiniciarSesion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'canShare');
    Reflect.deleteProperty(navigator, 'share');
  });

  it('comparte el ticket como imagen PNG (la persona elige WhatsApp)', async () => {
    const usuario = userEvent.setup();
    const lienzo = {
      scale: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: () => ({ width: 9 }),
      setLineDash: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      lienzo as unknown as CanvasRenderingContext2D,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((listo) => {
      listo(new Blob(['png'], { type: 'image/png' }));
    });
    const share = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    apiVentas('CAJERO');
    renderApp('/ventas/venta-1');

    await usuario.click(await screen.findByRole('button', { name: 'Compartir por WhatsApp' }));

    await waitFor(() => {
      expect(share).toHaveBeenCalledTimes(1);
    });
    const [{ files }] = share.mock.calls[0] as unknown as [{ files: File[] }];
    expect(files).toHaveLength(1);
    expect(files[0]?.name).toBe('ticket-10007.png');
    expect(files[0]?.type).toBe('image/png');
    // Lo que se dibuja es el ticket: el total aparece letra por letra en la imagen.
    const dibujado = lienzo.fillText.mock.calls.map(([letra]) => letra as string).join('');
    expect(dibujado).toContain('RD$150.50');
  });

  it('copia la imagen del ticket pidiendo el permiso en el mismo clic', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      scale: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: () => ({ width: 9 }),
      setLineDash: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((listo) => {
      listo(new Blob(['png'], { type: 'image/png' }));
    });
    // ClipboardItem guarda lo que recibe, para ver que la imagen llegó como promesa.
    class ItemFalso {
      constructor(readonly datos: Record<string, Promise<Blob> | Blob>) {}
    }
    vi.stubGlobal('ClipboardItem', ItemFalso);
    const write = vi.fn((_items: ItemFalso[]) => Promise.resolve());
    vi.spyOn(navigator.clipboard, 'write').mockImplementation(
      write as unknown as Clipboard['write'],
    );
    apiVentas('CAJERO');
    renderApp('/ventas/venta-1');

    await usuario.click(await screen.findByRole('button', { name: 'Copiar imagen del ticket' }));

    expect(await screen.findByText(/Imagen copiada/)).toBeInTheDocument();
    expect(write).toHaveBeenCalledTimes(1);
    const imagen = write.mock.calls[0]?.[0][0]?.datos['image/png'];
    expect(imagen).toBeInstanceOf(Promise);
    expect((await imagen)?.type).toBe('image/png');
  });
});
