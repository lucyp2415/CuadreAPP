import type {
  ClienteDatos,
  EstadoCuenta,
  ListaDeudores,
  Pagina,
  ProductoDatos,
  VentaDatos,
} from '@cuadre/shared';
import { MENSAJE_TELEFONO } from '@cuadre/shared';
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
import { useCarrito } from '../vender/carrito';

const ROSA: ClienteDatos = {
  id: 'cli-1',
  nombre: 'Rosa Peña',
  apellido: null,
  telefono: '8095550123',
  email: null,
  direccion: null,
  nota: null,
  cumpleanos: null,
  activo: true,
  saldo: 60000,
};
const JUAN: ClienteDatos = {
  id: 'cli-2',
  nombre: 'Juan Pérez',
  apellido: null,
  telefono: null,
  email: null,
  direccion: null,
  nota: null,
  cumpleanos: null,
  activo: true,
  saldo: 0,
};

const ESTADO: EstadoCuenta = {
  cliente: ROSA,
  fiado: 80000,
  abonado: 20000,
  saldo: 60000,
  movimientos: [
    {
      tipo: 'FIADO',
      id: 'v-1',
      fecha: '2026-12-01T15:00:00.000Z',
      numero: 3,
      monto: 80000,
      estado: 'COMPLETADA',
      saldo: 80000,
    },
    {
      tipo: 'ABONO',
      id: 'a-1',
      fecha: '2026-12-02T15:00:00.000Z',
      monto: 20000,
      metodoPago: 'EFECTIVO',
      anulado: false,
      motivoAnulacion: null,
      saldo: 60000,
    },
  ],
};

function api(rol: 'DUENO' | 'CAJERO' = 'DUENO', extra = {}) {
  return apiFalsa({
    'POST /auth/refresh': () => json(200, sesionDe(rol)),
    'GET /negocio': () => json(200, NEGOCIO),
    'GET /fiado/deudores': () =>
      json(200, { deudores: [ROSA], total: 60000 } satisfies ListaDeudores),
    'GET /clientes': (_: RequestInit | undefined, url: URL) => {
      const buscar = url.searchParams.get('buscar')?.toLowerCase() ?? '';
      return json(
        200,
        [JUAN, ROSA].filter((c) => c.nombre.toLowerCase().includes(buscar)),
      );
    },
    'GET /clientes/cli-1/estado-cuenta': () => json(200, ESTADO),
    ...extra,
  });
}

describe('Clientes y fiado', () => {
  beforeEach(() => {
    reiniciarSesion();
    useCarrito.getState().vaciar();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('muestra quién debe y el total por cobrar', async () => {
    const usuario = userEvent.setup();
    api();
    renderApp('/clientes');

    const total = await screen.findByRole('region', { name: 'Fiado por cobrar' });
    expect(await within(total).findByText('600.00')).toBeInTheDocument();
    expect(within(total).getByText('1 cliente debe')).toBeInTheDocument();
    const lista = await screen.findByRole('list', { name: 'Clientes' });
    expect(within(lista).getByText('Rosa Peña')).toBeInTheDocument();
    expect(within(lista).getByText('Debe RD$ 600.00')).toBeInTheDocument();
    expect(within(lista).queryByText('Juan Pérez')).not.toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Todos' }));
    expect(await screen.findByText('Juan Pérez')).toBeInTheDocument();
    expect(screen.getByText('Al día')).toBeInTheDocument();
  });

  it('estado de cuenta: abona y envía el recordatorio por WhatsApp', async () => {
    const usuario = userEvent.setup();
    const fetch = api('CAJERO', {
      'POST /fiado/abonos': () =>
        json(201, {
          abono: {
            id: 'a-2',
            clienteId: 'cli-1',
            monto: 25000,
            metodoPago: 'TRANSFERENCIA',
            creadoEn: '2026-12-05T15:00:00.000Z',
          },
          saldo: 35000,
        }),
    });
    renderApp('/clientes/cli-1');

    const saldo = await screen.findByRole('region', { name: 'Saldo' });
    expect(within(saldo).getByText('600.00')).toBeInTheDocument();
    const movimientos = screen.getByRole('list', { name: 'Movimientos del cliente' });
    // El abono (más reciente) va primero y baja la deuda con signo −.
    const [abono, fiado] = within(movimientos).getAllByRole('listitem');
    expect(abono).toHaveTextContent('Abono · Efectivo');
    expect(abono).toHaveTextContent('− RD$ 200.00');
    expect(fiado).toHaveTextContent('+ RD$ 800.00');

    const recordatorio = screen.getByRole('link', { name: 'Recordar por WhatsApp' });
    expect(recordatorio.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/18095550123\?text=/);
    expect(decodeURIComponent(recordatorio.getAttribute('href') ?? '')).toContain(
      'Hola, Rosa. Te saluda Colmado Doña Rosa',
    );
    // El cajero no edita clientes.
    expect(screen.queryByRole('button', { name: 'Editar cliente' })).not.toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Registrar abono' }));
    const hoja = screen.getByRole('dialog', { name: 'Abono de Rosa Peña' });
    for (const tecla of ['2', '5', '0']) {
      await usuario.click(within(hoja).getByRole('button', { name: tecla }));
    }
    await usuario.click(within(hoja).getByRole('radio', { name: 'Transferencia' }));
    await usuario.click(within(hoja).getByRole('button', { name: 'Registrar abono RD$ 250.00' }));

    expect(
      await screen.findByText('Abono de RD$ 250.00 registrado. Ahora debe RD$ 350.00.'),
    ).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'POST /fiado/abonos')).toEqual({
      clienteId: 'cli-1',
      monto: 25000,
      metodoPago: 'TRANSFERENCIA',
    });
  });

  it('el dueño desactiva un cliente (no lo borra) y lo activa de nuevo', async () => {
    const usuario = userEvent.setup();
    let activo = true;
    const fetch = api('DUENO', {
      'GET /clientes/cli-1/estado-cuenta': () =>
        json(200, { ...ESTADO, cliente: { ...ROSA, activo } }),
      'DELETE /clientes/cli-1': () => {
        activo = false;
        return new Response(null, { status: 204 });
      },
      'PATCH /clientes/cli-1': () => {
        activo = true;
        return json(200, { ...ROSA, activo });
      },
    });
    renderApp('/clientes/cli-1');

    await usuario.click(await screen.findByRole('button', { name: 'Desactivar cliente' }));
    const dialogo = screen.getByRole('alertdialog', { name: '¿Desactivar a Rosa Peña?' });
    expect(dialogo).toHaveTextContent('todavía debe RD$ 600.00');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Desactivar cliente' }));

    expect(await screen.findByText('Desactivamos a Rosa Peña.')).toBeInTheDocument();
    expect(await screen.findByText('No aparece para fiarle.')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Activar de nuevo' }));
    expect(await screen.findByText('Activamos a Rosa Peña de nuevo.')).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'PATCH /clientes/cli-1')).toEqual({ activo: true });
  });

  it('el dueño anula un abono con motivo; el cajero no ve el botón', async () => {
    const usuario = userEvent.setup();
    const fetch = api('DUENO', {
      'POST /fiado/abonos/a-1/anular': () =>
        json(200, {
          abono: {
            id: 'a-1',
            clienteId: 'cli-1',
            monto: 20000,
            metodoPago: 'EFECTIVO',
            creadoEn: '',
          },
          saldo: 80000,
        }),
    });
    renderApp('/clientes/cli-1');

    await usuario.click(await screen.findByRole('button', { name: 'Anular abono de RD$ 200.00' }));
    const hoja = screen.getByRole('dialog', { name: 'Anular abono' });
    await usuario.click(within(hoja).getByRole('button', { name: 'Anular abono de RD$ 200.00' }));
    expect(within(hoja).getByText('Escribe por qué anulas el abono.')).toBeInTheDocument();
    await usuario.type(within(hoja).getByLabelText('Motivo'), 'Se registró dos veces');
    await usuario.click(within(hoja).getByRole('button', { name: 'Anular abono de RD$ 200.00' }));

    expect(
      await screen.findByText('Anulamos el abono de RD$ 200.00. Ahora debe RD$ 800.00.'),
    ).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'POST /fiado/abonos/a-1/anular')).toEqual({
      motivo: 'Se registró dos veces',
    });
  });

  it('un abono anulado se ve tachado con su motivo y sin botón', async () => {
    api('CAJERO', {
      'GET /clientes/cli-1/estado-cuenta': () =>
        json(200, {
          ...ESTADO,
          movimientos: [
            ESTADO.movimientos[0],
            { ...ESTADO.movimientos[1], anulado: true, motivoAnulacion: 'Duplicado', saldo: 80000 },
          ],
        }),
    });
    renderApp('/clientes/cli-1');

    expect(await screen.findByText('Motivo: Duplicado')).toBeInTheDocument();
    expect(screen.getByText('Anulado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Anular abono/ })).not.toBeInTheDocument();
  });

  it('no deja abonar más de lo que debe', async () => {
    const usuario = userEvent.setup();
    api();
    renderApp('/clientes/cli-1');

    await usuario.click(await screen.findByRole('button', { name: 'Registrar abono' }));
    const hoja = screen.getByRole('dialog', { name: 'Abono de Rosa Peña' });
    for (const tecla of ['7', '0', '0']) {
      await usuario.click(within(hoja).getByRole('button', { name: tecla }));
    }
    expect(within(hoja).getByRole('alert')).toHaveTextContent(
      'El abono no puede ser mayor que lo que debe.',
    );
    expect(within(hoja).getByRole('button', { name: 'Registrar abono RD$ 700.00' })).toBeDisabled();
    await usuario.click(within(hoja).getByRole('button', { name: 'Paga todo (RD$ 600.00)' }));
    expect(within(hoja).getByRole('button', { name: 'Registrar abono RD$ 600.00' })).toBeEnabled();
  });

  it('vende fiado: exige el cliente y lo manda con la venta', async () => {
    const usuario = userEvent.setup();
    const producto: ProductoDatos = {
      id: 'prod-1',
      nombre: 'Salami',
      codigo: null,
      categoria: null,
      precio: 18500,
      costo: null,
      itbis: 0,
      existencias: 5,
      imagenUrl: null,
      activo: true,
    };
    const venta: VentaDatos = {
      id: 'venta-9',
      numero: 9,
      creadaEn: '2026-12-05T15:00:00.000Z',
      metodoPago: 'FIADO',
      pagos: [{ metodo: 'FIADO', monto: 18500 }],
      subtotal: 18500,
      itbis: 0,
      descuento: 0,
      descuentoPct: 0,
      total: 18500,
      recibido: null,
      devuelta: null,
      estado: 'COMPLETADA',
      motivoAnulacion: null,
      usuario: { id: 'usr-1', nombre: 'Rosa Peña' },
      cliente: { id: 'cli-2', nombre: 'Juan Pérez' },
      vendedor: null,
      items: [
        {
          id: 'i1',
          productoId: 'prod-1',
          nombre: 'Salami',
          cantidad: 1,
          precioUnit: 18500,
          precioLista: null,
          itbis: 0,
          total: 18500,
        },
      ],
    };
    const fetch = api('CAJERO', {
      'GET /categorias': () => json(200, []),
      'GET /productos': () =>
        json(200, {
          items: [producto],
          total: 1,
          pagina: 1,
          porPagina: 30,
        } satisfies Pagina<ProductoDatos>),
      'POST /ventas': () => json(201, venta),
      'GET /ventas/venta-9': () => json(200, venta),
    });
    renderApp('/vender');

    await usuario.click(await screen.findByRole('button', { name: /Salami/ }));
    await usuario.click(screen.getByRole('button', { name: 'Cobrar RD$ 185.00' }));
    await usuario.click(await screen.findByRole('radio', { name: /Fiado/ }));
    expect(screen.getByRole('button', { name: 'Fiar RD$ 185.00' })).toBeDisabled();

    await usuario.type(screen.getByLabelText('Buscar cliente'), 'juan');
    await usuario.click(
      await within(await screen.findByRole('list', { name: 'Clientes encontrados' })).findByRole(
        'button',
        { name: /Juan Pérez/ },
      ),
    );
    await usuario.click(screen.getByRole('button', { name: 'Fiar RD$ 185.00 a Juan' }));

    await screen.findByRole('heading', { name: '¡Venta registrada!' });
    expect(cuerpoEnviado(fetch, 'POST /ventas')).toEqual({
      items: [{ productoId: 'prod-1', cantidad: 1 }],
      metodoPago: 'FIADO',
      recibido: null,
      clienteId: 'cli-2',
    });
    expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
  });

  it('crea un cliente desde el cobro y valida el teléfono', async () => {
    const usuario = userEvent.setup();
    useCarrito.getState().agregarLibre(5000);
    const fetch = api('DUENO', {
      'POST /clientes': () =>
        json(201, {
          id: 'cli-3',
          nombre: 'Ana Nueva',
          telefono: '8295551234',
          nota: null,
          cumpleanos: null,
          activo: true,
          saldo: 0,
        }),
    });
    renderApp('/vender/cobro');

    await usuario.click(await screen.findByRole('radio', { name: /Fiado/ }));
    await usuario.type(screen.getByLabelText('Buscar cliente'), 'Ana Nueva');
    await usuario.click(await screen.findByRole('button', { name: 'Nuevo cliente: Ana Nueva' }));
    const hoja = screen.getByRole('dialog', { name: 'Nuevo cliente' });
    expect(within(hoja).getByLabelText('Nombre')).toHaveValue('Ana Nueva');

    await usuario.type(within(hoja).getByLabelText(/Teléfono/), '555');
    await usuario.click(within(hoja).getByRole('button', { name: 'Agregar cliente' }));
    expect(await within(hoja).findByText(MENSAJE_TELEFONO)).toBeInTheDocument();

    await usuario.clear(within(hoja).getByLabelText(/Teléfono/));
    await usuario.type(within(hoja).getByLabelText(/Teléfono/), '829-555-1234');
    await usuario.click(within(hoja).getByRole('button', { name: 'Agregar cliente' }));

    const elegido = await screen.findByRole('region', { name: 'Cliente del fiado' });
    expect(within(elegido).getByText('Ana Nueva')).toBeInTheDocument();
    expect(within(elegido).getByText('829-555-1234')).toBeInTheDocument();
    await waitFor(() => {
      expect(cuerpoEnviado(fetch, 'POST /clientes')).toEqual({
        nombre: 'Ana Nueva',
        apellido: null,
        telefono: '8295551234',
        email: null,
        direccion: null,
        nota: null,
        cumpleanos: null,
      });
    });
  });

  it('registra un cliente frecuente con apellido, correo y dirección', async () => {
    const usuario = userEvent.setup();
    const MARIA: ClienteDatos = {
      id: 'cli-9',
      nombre: 'María',
      apellido: 'Gómez',
      telefono: '8095550000',
      email: 'maria@correo.com',
      direccion: 'Av. Duarte 20',
      nota: null,
      cumpleanos: null,
      activo: true,
      saldo: 0,
    };
    const fetch = api('DUENO', {
      'POST /clientes': () => json(201, MARIA),
      'GET /clientes/cli-9/estado-cuenta': () =>
        json(200, { cliente: MARIA, fiado: 0, abonado: 0, saldo: 0, movimientos: [] }),
    });
    renderApp('/clientes');

    await usuario.click(await screen.findByRole('button', { name: 'Nuevo' }));
    const hoja = screen.getByRole('dialog', { name: 'Nuevo cliente' });
    await usuario.type(within(hoja).getByLabelText('Nombre'), 'María');
    await usuario.type(within(hoja).getByLabelText('Apellido (opcional)'), 'Gómez');
    await usuario.type(within(hoja).getByLabelText(/Teléfono/), '809-555-0000');
    await usuario.type(within(hoja).getByLabelText('Correo (opcional)'), 'maria@');
    await usuario.click(within(hoja).getByRole('button', { name: 'Agregar cliente' }));
    expect(await within(hoja).findByText(/Ese correo no parece válido/)).toBeInTheDocument();

    await usuario.type(within(hoja).getByLabelText('Correo (opcional)'), 'correo.com');
    await usuario.type(within(hoja).getByLabelText('Dirección (opcional)'), 'Av. Duarte 20');
    await usuario.click(within(hoja).getByRole('button', { name: 'Agregar cliente' }));

    expect(await screen.findByRole('heading', { name: 'María Gómez' })).toBeInTheDocument();
    const contacto = screen.getByRole('region', { name: 'Datos de contacto' });
    expect(within(contacto).getByRole('link', { name: 'maria@correo.com' })).toHaveAttribute(
      'href',
      'mailto:maria@correo.com',
    );
    expect(within(contacto).getByText('Av. Duarte 20')).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'POST /clientes')).toEqual({
      nombre: 'María',
      apellido: 'Gómez',
      telefono: '8095550000',
      email: 'maria@correo.com',
      direccion: 'Av. Duarte 20',
      nota: null,
      cumpleanos: null,
    });
  });

  it('el dueño descarga la lista de clientes para Excel', async () => {
    const usuario = userEvent.setup();
    const crearUrl = vi.fn(() => 'blob:clientes');
    // jsdom no crea URLs de blobs; afterEach (unstubAllGlobals) devuelve el URL de siempre.
    vi.stubGlobal(
      'URL',
      class extends URL {
        static override createObjectURL = crearUrl;
        static override revokeObjectURL = vi.fn();
      },
    );
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    api('DUENO', {
      'GET /clientes': () => json(200, [ROSA, { ...JUAN, email: 'juan@correo.com' }]),
    });
    renderApp('/clientes');

    await usuario.click(await screen.findByRole('button', { name: 'Descargar clientes (Excel)' }));
    expect(await screen.findByText('Descargamos 2 clientes (1 con correo).')).toBeInTheDocument();
    expect(crearUrl).toHaveBeenCalledTimes(1);
    expect(clic).toHaveBeenCalledTimes(1);
    clic.mockRestore();
  });

  it('el cajero no puede descargar la lista de clientes', async () => {
    api('CAJERO');
    renderApp('/clientes');
    expect(await screen.findByRole('heading', { name: 'Clientes' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Descargar clientes (Excel)' }),
    ).not.toBeInTheDocument();
  });

  it('en una venta normal el cliente es opcional', async () => {
    const usuario = userEvent.setup();
    useCarrito.getState().agregarLibre(5000);
    const fetch = api('CAJERO', {
      'GET /caja/actual': () => json(200, { caja: { id: 'caja-1' } }),
      'POST /ventas': () => json(201, { id: 'venta-1' }),
    });
    renderApp('/vender/cobro');

    // Sin cliente se puede confirmar.
    await usuario.click(await screen.findByRole('radio', { name: 'Tarjeta' }));
    expect(screen.getByRole('button', { name: 'Confirmar venta RD$ 50.00' })).toBeEnabled();

    await usuario.click(screen.getByRole('button', { name: 'Agregar cliente (opcional)' }));
    await usuario.type(screen.getByLabelText('Buscar cliente'), 'juan');
    await usuario.click(await screen.findByRole('button', { name: /Juan Pérez/ }));
    expect(screen.getByRole('region', { name: 'Cliente de la venta' })).toHaveTextContent(
      'Juan Pérez',
    );
    await usuario.click(screen.getByRole('button', { name: 'Confirmar venta RD$ 50.00' }));

    await waitFor(() => {
      expect(cuerpoEnviado(fetch, 'POST /ventas')).toMatchObject({
        metodoPago: 'TARJETA',
        clienteId: 'cli-2',
      });
    });
  });
});
