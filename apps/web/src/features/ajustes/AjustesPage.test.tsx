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
import { useSesion } from '../auth/sesion';

describe('Ajustes', () => {
  beforeEach(() => {
    reiniciarSesion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('el dueño cambia los datos del negocio y el ITBIS', async () => {
    const usuario = userEvent.setup();
    const fetch = apiFalsa({
      'POST /auth/refresh': () => json(200, sesionDe('DUENO')),
      'GET /negocio': () => json(200, NEGOCIO),
      'PATCH /negocio': () =>
        json(200, {
          ...NEGOCIO,
          rnc: '101234567',
          telefono: '809-555-1234',
          preciosIncluyenItbis: false,
        }),
    });
    renderApp('/ajustes');

    const guardar = await screen.findByRole('button', { name: 'Guardar cambios' });
    expect(guardar).toBeDisabled();

    await usuario.type(screen.getByLabelText('RNC o cédula'), '1-01-23456-7');
    await usuario.type(screen.getByLabelText('Teléfono'), '809-555-1234');
    const itbis = screen.getByRole('switch', { name: 'Mis precios ya incluyen ITBIS' });
    expect(itbis).toHaveAttribute('aria-checked', 'true');
    await usuario.click(itbis);
    expect(itbis).toHaveAttribute('aria-checked', 'false');
    await usuario.click(guardar);

    expect(await screen.findByText('Guardamos los datos de tu negocio.')).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'PATCH /negocio')).toEqual({
      nombre: 'Colmado Doña Rosa',
      rnc: '101234567',
      telefono: '809-555-1234',
      direccion: null,
      preciosIncluyenItbis: false,
      permitirVentaSinStock: true,
      diasCambio: 5,
      usaFiado: true,
    });
    expect(useSesion.getState().negocio?.preciosIncluyenItbis).toBe(false);
  });

  it('el dueño llega a las categorías de productos desde Ajustes y vuelve', async () => {
    const usuario = userEvent.setup();
    apiFalsa({
      'POST /auth/refresh': () => json(200, sesionDe('DUENO')),
      'GET /negocio': () => json(200, NEGOCIO),
      'GET /categorias': () => json(200, [{ id: 'cat-1', nombre: 'Bebidas', productos: 3 }]),
    });
    const { router } = renderApp('/ajustes');

    await usuario.click(await screen.findByRole('link', { name: /Categorías de productos/ }));
    expect(await screen.findByRole('heading', { name: 'Categorías' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/inventario/categorias');
    await usuario.click(screen.getByRole('link', { name: 'Volver a Ajustes' }));
    expect(await screen.findByRole('heading', { name: 'Ajustes' })).toBeInTheDocument();
  });

  it('valida el RNC antes de enviar', async () => {
    const usuario = userEvent.setup();
    const fetch = apiFalsa({
      'POST /auth/refresh': () => json(200, sesionDe('DUENO')),
      'GET /negocio': () => json(200, NEGOCIO),
    });
    renderApp('/ajustes');

    await usuario.type(await screen.findByLabelText('RNC o cédula'), '123');
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(
      await screen.findByText('El RNC lleva 9 dígitos (o 11 si es una cédula).'),
    ).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'PATCH /negocio')).toBeUndefined();
  });

  it('el cajero ve los datos pero no puede cambiarlos', async () => {
    apiFalsa({
      'POST /auth/refresh': () => json(200, sesionDe('CAJERO')),
      'GET /negocio': () => json(200, NEGOCIO),
    });
    renderApp('/ajustes');

    expect(
      await screen.findByText('Solo el dueño del negocio puede cambiar estos datos.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre del negocio')).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'Mis precios ya incluyen ITBIS' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Guardar cambios' })).not.toBeInTheDocument();
  });

  it('cambia el tema y cierra la sesión', async () => {
    const usuario = userEvent.setup();
    const fetch = apiFalsa({
      'POST /auth/refresh': () => json(200, sesionDe('DUENO')),
      'GET /negocio': () => json(200, NEGOCIO),
      'POST /auth/logout': () => new Response(null, { status: 204 }),
    });
    renderApp('/ajustes');

    const temas = await screen.findByRole('radiogroup', { name: 'Tema' });
    await usuario.click(within(temas).getByRole('radio', { name: 'Oscuro' }));
    expect(document.documentElement).toHaveClass('dark');

    await usuario.click(
      within(screen.getByRole('main')).getByRole('button', {
        name: 'Cerrar sesión / cambiar usuario',
      }),
    );

    // Queda en "Entrar", lista para que entre otra persona.
    expect(await screen.findByText('Entra a tu negocio')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/auth/logout'),
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
    expect(useSesion.getState().estado).toBe('anonimo');
  });
});
