import type { CatalogoDatos } from '@cuadre/shared';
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
import type * as Pdf from './pdf-catalogo';
import { nombreArchivoCatalogo, pdfCatalogo, textoPdf } from './pdf-catalogo';

// El PDF de verdad se prueba abajo; en la pantalla se puede reemplazar con `mockResolvedValueOnce`.
vi.mock('./pdf-catalogo', async (original) => {
  const real = await original<typeof Pdf>();
  return { ...real, pdfCatalogo: vi.fn(real.pdfCatalogo) };
});

const CATALOGO: CatalogoDatos = {
  negocio: { nombre: 'Zyra Store', telefono: '809-555-1234', direccion: 'Calle 1, Santiago' },
  categorias: [
    {
      id: 'cat-1',
      nombre: 'Carteras',
      productos: [{ id: 'p1', nombre: 'Cartera roja', precio: 80_000, imagenUrl: '/fotos/a.jpg' }],
    },
    {
      id: 'cat-2',
      nombre: 'Perfumes',
      productos: [
        { id: 'p2', nombre: 'Ámbar', precio: 118_000, imagenUrl: null },
        { id: 'p3', nombre: 'Zafiro', precio: 150_000, imagenUrl: null },
      ],
    },
    {
      id: null,
      nombre: 'Otros',
      productos: [{ id: 'p4', nombre: 'Llavero', precio: 10_000, imagenUrl: null }],
    },
  ],
};

const TOKEN = 'a'.repeat(32);

function apiCatalogo(rol: 'DUENO' | 'CAJERO' = 'DUENO', token: string | null = null) {
  let actual = token;
  return apiFalsa({
    'POST /auth/refresh': () => json(200, sesionDe(rol)),
    'GET /negocio': () => json(200, NEGOCIO),
    'GET /catalogo': () => json(200, CATALOGO),
    'GET /catalogo/enlace': () => json(200, { token: actual }),
    'POST /catalogo/enlace': () => {
      actual = TOKEN;
      return json(200, { token: actual });
    },
    'DELETE /catalogo/enlace': () => {
      actual = null;
      return json(204);
    },
  });
}

describe('Catálogo', () => {
  beforeEach(() => {
    reiniciarSesion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('muestra los productos por categoría y filtra por las elegidas', async () => {
    const usuario = userEvent.setup();
    apiCatalogo();
    renderApp('/catalogo');

    const vista = await screen.findByRole('heading', { name: 'Así lo ven tus clientes' });
    expect(screen.getByText('4 productos · 3 sin foto (salen con sus iniciales)')).toBeVisible();
    expect(screen.getByRole('img', { name: 'Cartera roja' })).toHaveAttribute(
      'src',
      'http://localhost:3000/api/fotos/a.jpg',
    );
    expect(screen.getByText('RD$ 1,180.00')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: /Perfumes/ }));
    expect(screen.getByRole('button', { name: /Perfumes/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Todas' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('2 productos')).toBeVisible();
    const seccion = vista.closest('section');
    if (!seccion) throw new Error('Falta la vista del catálogo');
    expect(within(seccion).queryByText('Cartera roja')).not.toBeInTheDocument();
    expect(within(seccion).getByText('Zafiro')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Todas' }));
    expect(within(seccion).getByText('Cartera roja')).toBeInTheDocument();
  });

  it('descarga el PDF solo con las categorías elegidas', async () => {
    const usuario = userEvent.setup();
    apiCatalogo();
    const crear = vi.fn(() => 'blob:pdf');
    URL.createObjectURL = crear;
    URL.revokeObjectURL = vi.fn();
    const generar = vi.mocked(pdfCatalogo);
    generar.mockResolvedValueOnce(new Blob(['%PDF'], { type: 'application/pdf' }));
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderApp('/catalogo?categorias=cat-2,otros');

    await usuario.click(await screen.findByRole('button', { name: 'Descargar PDF' }));

    await waitFor(() => {
      expect(clic).toHaveBeenCalled();
    });
    const enviado = generar.mock.calls[0]?.[0];
    expect(enviado?.categorias.map((c) => c.nombre)).toEqual(['Perfumes', 'Otros']);
    expect(crear).toHaveBeenCalled();
    clic.mockRestore();
  });

  it('el dueño crea el enlace, lo copia con las categorías elegidas y lo apaga', async () => {
    const usuario = userEvent.setup();
    apiCatalogo();
    const escribir = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: escribir },
      configurable: true,
    });
    renderApp('/catalogo?categorias=cat-2');

    await usuario.click(await screen.findByRole('button', { name: 'Crear enlace' }));
    const url = `http://localhost:3000/c/${TOKEN}?categorias=cat-2`;
    expect(await screen.findByLabelText('Enlace del catálogo')).toHaveTextContent(url);
    expect(screen.getByRole('link', { name: 'Ver como cliente' })).toHaveAttribute('href', url);

    await usuario.click(screen.getByRole('button', { name: 'Copiar enlace' }));
    expect(escribir).toHaveBeenCalledWith(url);
    expect(await screen.findByText(/Enlace copiado/)).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Apagar enlace' }));
    const dialogo = await screen.findByRole('alertdialog', { name: '¿Apagar el enlace?' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Apagar enlace' }));
    expect(await screen.findByRole('button', { name: 'Crear enlace' })).toBeInTheDocument();
  });

  it('el cajero usa el enlace pero no lo crea ni lo apaga', async () => {
    apiCatalogo('CAJERO', TOKEN);
    renderApp('/catalogo');

    expect(await screen.findByRole('button', { name: 'Copiar enlace' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apagar enlace' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cambiar enlace' })).not.toBeInTheDocument();
  });

  it('el cliente abre el enlace público sin cuenta y elige categorías', async () => {
    const usuario = userEvent.setup();
    const fetch = apiFalsa({
      [`GET /catalogo/publico/${TOKEN}`]: () => json(200, CATALOGO),
    });
    renderApp(`/c/${TOKEN}?categorias=cat-1`);

    expect(await screen.findByRole('heading', { name: 'Zyra Store' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '809-555-1234' })).toHaveAttribute(
      'href',
      'tel:8095551234',
    );
    expect(screen.getByText('Cartera roja')).toBeInTheDocument();
    expect(screen.queryByText('Zafiro')).not.toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Todas' }));
    expect(screen.getByText('Zafiro')).toBeInTheDocument();
    // Sin sesión: no pide refresh ni manda token.
    const rutas = fetch.mock.calls.map(([url]) =>
      url instanceof Request ? url.url : url.toString(),
    );
    const llamada = fetch.mock.calls[rutas.findIndex((r) => r.includes('/catalogo/publico/'))];
    expect(new Headers(llamada?.[1]?.headers).has('Authorization')).toBe(false);
    expect(rutas.some((r) => r.includes('/auth/refresh'))).toBe(false);
  });

  it('el enlace apagado muestra un mensaje claro', async () => {
    apiFalsa({
      [`GET /catalogo/publico/${TOKEN}`]: () =>
        json(404, {
          statusCode: 404,
          code: 'CATALOGO_NO_ENCONTRADO',
          message: 'Este catálogo no existe o el negocio ya no lo comparte.',
        }),
    });
    renderApp(`/c/${TOKEN}`);
    expect(
      await screen.findByText('Este catálogo no existe o el negocio ya no lo comparte.'),
    ).toBeInTheDocument();
  });
});

describe('PDF del catálogo', () => {
  it('cambia los símbolos que la letra del PDF no tiene', () => {
    expect(textoPdf('Perfume “Ámbar” – 100 ml…  ñ')).toBe('Perfume "Ámbar" - 100 ml... ñ');
    expect(textoPdf('Set 🎁 regalo')).toBe('Set regalo');
    expect(textoPdf('Ŝkatolo')).toBe('Skatolo');
  });

  it('nombra el archivo con el negocio y la categoría si es una sola', () => {
    expect(nombreArchivoCatalogo(CATALOGO)).toBe('catalogo-zyra-store.pdf');
    expect(
      nombreArchivoCatalogo({ ...CATALOGO, categorias: CATALOGO.categorias.slice(1, 2) }),
    ).toBe('catalogo-zyra-store-perfumes.pdf');
  });

  it('crea un PDF aunque no haya fotos', async () => {
    const sinFotos: CatalogoDatos = {
      ...CATALOGO,
      categorias: CATALOGO.categorias.map((c) => ({
        ...c,
        productos: c.productos.map((p) => ({ ...p, imagenUrl: null })),
      })),
    };
    const pdf = await pdfCatalogo(sinFotos, new Date('2026-12-07T15:00:00Z'));
    expect(pdf.type).toBe('application/pdf');
    const texto = await pdf.text();
    expect(texto.startsWith('%PDF-')).toBe(true);
  });
});
