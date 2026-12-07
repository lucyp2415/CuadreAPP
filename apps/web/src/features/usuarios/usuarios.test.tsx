import type { UsuarioNegocio } from '@cuadre/shared';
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

const YO: UsuarioNegocio = {
  id: 'usr-1',
  nombre: 'Rosa Peña',
  email: 'rosa@colmado.do',
  rol: 'DUENO',
  activo: true,
};
const CAJERO: UsuarioNegocio = {
  id: 'usr-2',
  nombre: 'Juan Pérez',
  email: 'juan@colmado.do',
  rol: 'CAJERO',
  activo: true,
};

function api(rol: 'DUENO' | 'CAJERO' = 'DUENO', extra = {}) {
  return apiFalsa({
    'POST /auth/refresh': () => json(200, sesionDe(rol)),
    'GET /negocio': () => json(200, NEGOCIO),
    'GET /usuarios': () => json(200, [YO, CAJERO]),
    ...extra,
  });
}

describe('Usuarios', () => {
  beforeEach(() => {
    reiniciarSesion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('el dueño llega desde Ajustes y ve a su gente con su rol', async () => {
    const usuario = userEvent.setup();
    api();
    renderApp('/ajustes');

    await usuario.click(await screen.findByRole('link', { name: /Usuarios/ }));
    const juan = await screen.findByRole('button', { name: /Juan Pérez/ });
    expect(within(juan).getByText('Vendedor/a')).toBeInTheDocument();
    const rosa = screen.getByRole('button', { name: /Rosa Peña/ });
    expect(within(rosa).getByText('(tú)')).toBeInTheDocument();
    expect(within(rosa).getByText('Dueño')).toBeInTheDocument();
  });

  it('agrega un cajero', async () => {
    const usuario = userEvent.setup();
    const fetch = api('DUENO', {
      'POST /usuarios': () =>
        json(201, { ...CAJERO, id: 'usr-3', nombre: 'Ana', email: 'ana@colmado.do' }),
    });
    renderApp('/ajustes/usuarios');

    await usuario.click(await screen.findByRole('button', { name: 'Agregar' }));
    const hoja = screen.getByRole('dialog', { name: 'Agregar usuario' });
    await usuario.type(within(hoja).getByLabelText('Nombre'), 'Ana');
    await usuario.type(within(hoja).getByLabelText('Correo'), 'Ana@Colmado.do');
    await usuario.type(within(hoja).getByLabelText('Contraseña'), 'clave-de-ana');
    await usuario.click(within(hoja).getByRole('button', { name: 'Agregar usuario' }));

    expect(await screen.findByText(/Agregamos a Ana/)).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'POST /usuarios')).toEqual({
      nombre: 'Ana',
      email: 'ana@colmado.do',
      password: 'clave-de-ana',
      rol: 'CAJERO',
    });
  });

  it('desactiva a un cajero sin tocar su contraseña', async () => {
    const usuario = userEvent.setup();
    const fetch = api('DUENO', {
      'PATCH /usuarios/usr-2': () => json(200, { ...CAJERO, activo: false }),
    });
    renderApp('/ajustes/usuarios');

    await usuario.click(await screen.findByRole('button', { name: /Juan Pérez/ }));
    const hoja = screen.getByRole('dialog', { name: 'Editar a Juan Pérez' });
    await usuario.click(within(hoja).getByRole('switch', { name: 'Puede entrar a Cuadre' }));
    await usuario.click(within(hoja).getByRole('button', { name: 'Guardar cambios' }));

    expect(
      await screen.findByText('Desactivamos a Juan Pérez: ya no puede entrar.'),
    ).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'PATCH /usuarios/usr-2')).toEqual({
      nombre: 'Juan Pérez',
      email: 'juan@colmado.do',
      rol: 'CAJERO',
      activo: false,
    });
  });

  it('el dueño no puede quitarse el rol ni desactivarse', async () => {
    const usuario = userEvent.setup();
    api();
    renderApp('/ajustes/usuarios');

    await usuario.click(await screen.findByRole('button', { name: /Rosa Peña/ }));
    const hoja = screen.getByRole('dialog', { name: 'Tu usuario' });
    expect(within(hoja).getByRole('switch', { name: 'Puede entrar a Cuadre' })).toBeDisabled();
    expect(within(hoja).getByRole('radio', { name: /Vendedor\/a/ })).toBeDisabled();
  });

  it('el cajero no entra a Usuarios', async () => {
    api('CAJERO');
    const { router } = renderApp('/ajustes/usuarios');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/ajustes');
    });
    expect(screen.queryByRole('link', { name: /Usuarios/ })).not.toBeInTheDocument();
  });
});
