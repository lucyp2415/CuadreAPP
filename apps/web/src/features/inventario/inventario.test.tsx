import type { CategoriaDatos, Pagina, ProductoDatos } from '@cuadre/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Fotos from '../../lib/fotos';
import { reducirFoto } from '../../lib/fotos';
import {
  apiFalsa,
  cuerpoEnviado,
  json,
  NEGOCIO,
  reiniciarSesion,
  renderApp,
  sesionDe,
} from '../../test/api-falsa';

// jsdom no dibuja: la foto "reducida" es la misma que se elige.
vi.mock('../../lib/fotos', async (original) => ({
  ...(await original<typeof Fotos>()),
  reducirFoto: vi.fn((archivo: Blob) => Promise.resolve(archivo)),
}));

const BEBIDAS: CategoriaDatos = { id: 'cat-1', nombre: 'Bebidas', productos: 1 };

function producto(datos: Partial<ProductoDatos> = {}): ProductoDatos {
  return {
    id: 'prod-1',
    nombre: 'Refresco Rojo 20 oz',
    codigo: '7460001',
    categoria: { id: BEBIDAS.id, nombre: BEBIDAS.nombre },
    precio: 6000,
    costo: 4200,
    itbis: 18,
    existencias: 24,
    imagenUrl: null,
    activo: true,
    ...datos,
  };
}

const AGOTADO = producto({ id: 'prod-2', nombre: 'Leche Rica', codigo: null, existencias: 0 });

function pagina(items: ProductoDatos[]): Pagina<ProductoDatos> {
  return { items, total: items.length, pagina: 1, porPagina: 30 };
}

/** API base: sesión, negocio, categorías y la lista (que respeta `agotados` y `buscar`). */
function apiInventario(rol: 'DUENO' | 'CAJERO' = 'DUENO', extra = {}) {
  return apiFalsa({
    'POST /auth/refresh': () => json(200, sesionDe(rol)),
    'GET /negocio': () => json(200, NEGOCIO),
    'GET /categorias': () => json(200, [BEBIDAS]),
    'GET /productos': (_, url) => {
      let lista = [producto(), AGOTADO];
      if (url.searchParams.get('agotados') === 'true')
        lista = lista.filter((p) => p.existencias <= 0);
      const buscar = url.searchParams.get('buscar')?.toLowerCase();
      if (buscar) lista = lista.filter((p) => p.nombre.toLowerCase().includes(buscar));
      return json(200, pagina(lista));
    },
    ...extra,
  });
}

describe('Inventario', () => {
  beforeEach(() => {
    reiniciarSesion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lista los productos con precio, existencias y la alerta de agotados', async () => {
    apiInventario();
    renderApp('/inventario');

    const fila = (await screen.findByText('Refresco Rojo 20 oz')).closest('a');
    expect(fila).toHaveAttribute('href', '/inventario/prod-1');
    expect(within(fila as HTMLElement).getByText('RD$ 60.00')).toBeInTheDocument();
    expect(within(fila as HTMLElement).getByText('24 disponibles')).toBeInTheDocument();
    expect(screen.getByText('Agotado')).toBeInTheDocument();
    expect(await screen.findByText('Tienes 1 producto agotado.')).toBeInTheDocument();
  });

  it('busca por nombre y filtra los agotados', async () => {
    const usuario = userEvent.setup();
    const fetch = apiInventario();
    renderApp('/inventario');

    await usuario.type(
      await screen.findByLabelText('Buscar producto por nombre o código'),
      'leche',
    );
    await waitFor(() => {
      expect(screen.queryByText('Refresco Rojo 20 oz')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Leche Rica')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/productos?buscar=leche'),
      expect.anything(),
    );

    await usuario.click(screen.getByRole('button', { name: /Agotados/ }));
    expect(screen.getByRole('button', { name: /Agotados/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('el dueño crea un producto escribiendo el precio como lo dice la gente', async () => {
    const usuario = userEvent.setup();
    const fetch = apiInventario('DUENO', {
      'POST /productos': () =>
        json(201, producto({ id: 'prod-9', nombre: 'Arroz Selecto 5 lb', existencias: 12 })),
    });
    renderApp('/inventario');

    await usuario.click(await screen.findByRole('link', { name: 'Nuevo' }));
    await usuario.type(await screen.findByLabelText('Nombre del producto'), 'Arroz Selecto 5 lb');
    await usuario.type(screen.getByLabelText('Precio de venta (RD$)'), '1,250.50');
    await usuario.type(screen.getByLabelText('Costo (RD$)'), '980');
    await usuario.click(screen.getByRole('radio', { name: /Con ITBIS/ }));
    await usuario.selectOptions(screen.getByLabelText('Categoría'), 'Bebidas');
    await usuario.type(screen.getByLabelText('¿Cuántos tienes ahora?'), '12');
    await usuario.click(screen.getByRole('button', { name: 'Guardar producto' }));

    expect(
      await screen.findByText('Agregamos “Arroz Selecto 5 lb” a tu inventario.'),
    ).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'POST /productos')).toEqual({
      nombre: 'Arroz Selecto 5 lb',
      codigo: null,
      categoriaId: 'cat-1',
      precio: 125050,
      costo: 98000,
      itbis: 18,
      existencias: 12,
    });
  });

  it('el producto nuevo puede llevar foto: se sube después de crearlo', async () => {
    const usuario = userEvent.setup();
    const fetch = apiInventario('DUENO', {
      'POST /productos': () => json(201, producto({ id: 'prod-9', nombre: 'Perfume' })),
      'PUT /productos/prod-9/foto': () =>
        json(200, producto({ id: 'prod-9', imagenUrl: '/fotos/abc.jpg' })),
    });
    renderApp('/inventario/nuevo');

    const boton = await screen.findByRole('button', { name: 'Agregar foto' });
    const entrada = boton.parentElement?.querySelector<HTMLInputElement>('input[type=file]');
    if (!entrada) throw new Error('Falta el campo de la foto');
    await usuario.upload(entrada, new File(['x'], 'foto.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByRole('button', { name: 'Cambiar foto' })).toBeInTheDocument();

    await usuario.type(screen.getByLabelText('Nombre del producto'), 'Perfume');
    await usuario.type(screen.getByLabelText('Precio de venta (RD$)'), '1500');
    await usuario.click(screen.getByRole('radio', { name: /Sin ITBIS/ }));
    await usuario.click(screen.getByRole('button', { name: 'Guardar producto' }));

    expect(await screen.findByText('Agregamos “Perfume” a tu inventario.')).toBeInTheDocument();
    const rutas = fetch.mock.calls.map(([, init]) => init?.method ?? 'GET');
    expect(rutas.indexOf('PUT')).toBeGreaterThan(rutas.indexOf('POST'));
  });

  it('valida antes de enviar: precio obligatorio y montos legibles', async () => {
    const usuario = userEvent.setup();
    const fetch = apiInventario();
    renderApp('/inventario/nuevo');

    await usuario.type(await screen.findByLabelText('Nombre del producto'), 'Pan');
    await usuario.type(screen.getByLabelText('Costo (RD$)'), 'diez');
    await usuario.click(screen.getByRole('button', { name: 'Guardar producto' }));

    expect(await screen.findByText('Escribe el precio.')).toBeInTheDocument();
    expect(screen.getByText('Escribe un monto válido, por ejemplo 125.50.')).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'POST /productos')).toBeUndefined();
  });

  it('muestra el error de código repetido debajo del campo código', async () => {
    const usuario = userEvent.setup();
    apiInventario('DUENO', {
      'POST /productos': () =>
        json(409, {
          statusCode: 409,
          code: 'CODIGO_EN_USO',
          message: 'Ese código ya lo tiene otro producto: Café 1.',
        }),
    });
    renderApp('/inventario/nuevo');

    await usuario.type(await screen.findByLabelText('Nombre del producto'), 'Café 2');
    await usuario.type(screen.getByLabelText('Precio de venta (RD$)'), '100');
    await usuario.type(screen.getByLabelText('Código'), 'CAF-9');
    await usuario.click(screen.getByRole('button', { name: 'Guardar producto' }));

    expect(await screen.findByLabelText('Código')).toHaveAccessibleDescription(
      'Ese código ya lo tiene otro producto: Café 1.',
    );
  });

  it('el dueño ajusta existencias y ve el cambio con signo', async () => {
    const usuario = userEvent.setup();
    const fetch = apiInventario('DUENO', {
      'GET /productos/prod-1': () => json(200, producto()),
      'POST /productos/prod-1/ajuste-stock': () =>
        json(200, { producto: producto({ existencias: 29 }), antes: 24, despues: 29 }),
    });
    renderApp('/inventario/prod-1');

    await usuario.click(await screen.findByRole('button', { name: 'Ajustar existencias' }));
    const hoja = screen.getByRole('dialog', { name: 'Ajustar existencias' });
    await usuario.type(within(hoja).getByLabelText('Cantidad'), '5');
    expect(within(hoja).getByText('29')).toBeInTheDocument();
    await usuario.type(within(hoja).getByLabelText('Motivo'), 'Llegó el pedido');
    await usuario.click(within(hoja).getByRole('button', { name: 'Guardar ajuste' }));

    expect(
      await screen.findByText('Existencias de Refresco Rojo 20 oz: 24 → 29 (+5).'),
    ).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'POST /productos/prod-1/ajuste-stock')).toEqual({
      tipo: 'ENTRADA',
      cantidad: 5,
      motivo: 'Llegó el pedido',
    });
  });

  it('el dueño sube, ve y quita la foto del producto', async () => {
    const usuario = userEvent.setup();
    let actual = producto();
    const fetch = apiInventario('DUENO', {
      'GET /productos/prod-1': () => json(200, actual),
      'PUT /productos/prod-1/foto': () => {
        actual = producto({ imagenUrl: '/fotos/abc.jpg' });
        return json(200, actual);
      },
      'DELETE /productos/prod-1/foto': () => {
        actual = producto();
        return json(200, actual);
      },
    });
    renderApp('/inventario/prod-1');

    const foto = new File(['x'], 'foto.png', { type: 'image/png' });
    const boton = await screen.findByRole('button', { name: 'Agregar foto' });
    const entrada = boton.parentElement?.querySelector<HTMLInputElement>('input[type=file]');
    if (!entrada) throw new Error('Falta el campo de la foto');
    await usuario.upload(entrada, foto);

    expect(await screen.findByText('Guardamos la foto del producto.')).toBeInTheDocument();
    expect(reducirFoto).toHaveBeenCalledWith(foto);
    const envio = fetch.mock.calls.find(([, init]) => init?.method === 'PUT')?.[1]?.body;
    expect(envio).toBeInstanceOf(FormData);
    expect((envio as FormData).get('foto')).toBeInstanceOf(Blob);
    expect(screen.getByRole('img', { name: 'Foto de Refresco Rojo 20 oz' })).toHaveAttribute(
      'src',
      'http://localhost:3000/api/fotos/abc.jpg',
    );

    await usuario.click(screen.getByRole('button', { name: 'Quitar foto' }));
    expect(await screen.findByText('Quitamos la foto del producto.')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Foto de/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agregar foto' })).toBeInTheDocument();
  });

  it('el dueño edita el precio y desactiva el producto con confirmación', async () => {
    const usuario = userEvent.setup();
    const fetch = apiInventario('DUENO', {
      'GET /productos/prod-1': () => json(200, producto()),
      'PATCH /productos/prod-1': () => json(200, producto({ precio: 6500 })),
      'DELETE /productos/prod-1': () => new Response(null, { status: 204 }),
    });
    renderApp('/inventario/prod-1');

    const precio = await screen.findByLabelText('Precio de venta (RD$)');
    expect(precio).toHaveValue('60');
    await usuario.clear(precio);
    await usuario.type(precio, '65');
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Guardamos los cambios del producto.')).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'PATCH /productos/prod-1')).toMatchObject({ precio: 6500 });

    await usuario.click(screen.getByRole('button', { name: 'Desactivar producto' }));
    const dialogo = screen.getByRole('alertdialog', { name: '¿Desactivar Refresco Rojo 20 oz?' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Desactivar' }));

    expect(await screen.findByText(/Desactivamos “Refresco Rojo 20 oz”/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Deshacer' })).toHaveAttribute(
      'href',
      '/inventario/prod-1',
    );
  });

  it('el dueño encuentra los desactivados para activarlos de nuevo', async () => {
    const usuario = userEvent.setup();
    const fetch = apiInventario('DUENO', {
      'GET /productos': (_: RequestInit | undefined, url: URL) =>
        json(
          200,
          pagina(
            url.searchParams.get('desactivados') === 'true'
              ? [producto({ id: 'prod-7', nombre: 'Vela', activo: false })]
              : [producto()],
          ),
        ),
    });
    renderApp('/inventario');

    await usuario.click(await screen.findByRole('button', { name: 'Desactivados' }));
    const fila = (await screen.findByText('Vela')).closest('a');
    expect(fila).toHaveAttribute('href', '/inventario/prod-7');
    expect(within(fila as HTMLElement).getByText('Desactivado')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/productos?desactivados=true'),
      expect.anything(),
    );
  });

  it('el cajero ve la lista pero no puede crear ni editar', async () => {
    apiInventario('CAJERO');
    const { router } = renderApp('/inventario');

    expect(await screen.findByText('Refresco Rojo 20 oz')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Nuevo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Refresco Rojo/ })).not.toBeInTheDocument();

    await router.navigate('/inventario/nuevo');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/inventario');
    });
  });

  it('las categorías se crean y se borran con confirmación', async () => {
    const usuario = userEvent.setup();
    const fetch = apiInventario('DUENO', {
      'POST /categorias': () => json(201, { id: 'cat-2', nombre: 'Víveres', productos: 0 }),
      'DELETE /categorias/cat-1': () => new Response(null, { status: 204 }),
    });
    renderApp('/inventario/categorias');

    const nueva = await screen.findByRole('region', { name: 'Nueva categoría' });
    await usuario.type(within(nueva).getByLabelText('Nombre de la categoría'), 'Víveres');
    await usuario.click(within(nueva).getByRole('button', { name: 'Agregar categoría' }));
    expect(await screen.findByText('Agregamos la categoría “Víveres”.')).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'POST /categorias')).toEqual({ nombre: 'Víveres' });

    await usuario.click(screen.getByRole('button', { name: 'Borrar Bebidas' }));
    const dialogo = screen.getByRole('alertdialog', { name: '¿Borrar Bebidas?' });
    expect(
      within(dialogo).getByText('Su producto no se borra: queda sin categoría.'),
    ).toBeInTheDocument();
    await usuario.click(within(dialogo).getByRole('button', { name: 'Borrar categoría' }));
    expect(await screen.findByText('Borramos la categoría “Bebidas”.')).toBeInTheDocument();
  });
});
