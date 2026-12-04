import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiFalsa,
  cuerpoEnviado,
  json,
  reiniciarSesion,
  renderApp,
  sesionDe,
} from '../../test/api-falsa';

const SIN_SESION = () =>
  json(401, { statusCode: 401, code: 'SESION_VENCIDA', message: 'Tu sesión se venció.' });

describe('Sesión y acceso', () => {
  beforeEach(() => {
    reiniciarSesion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sin sesión, las pantallas del negocio mandan a la bienvenida', async () => {
    apiFalsa({ 'POST /auth/refresh': SIN_SESION });
    renderApp('/ajustes');

    expect(await screen.findByText('Tu negocio, cuadrado.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Crear mi negocio' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ya tengo cuenta' })).toBeInTheDocument();
  });

  it('con la cookie de sesión, al abrir la app entra directo', async () => {
    apiFalsa({ 'POST /auth/refresh': () => json(200, sesionDe()) });
    renderApp('/');

    expect(await screen.findByRole('heading', { name: '¡Hola, Rosa!' })).toBeInTheDocument();
    expect(
      screen.getAllByRole('navigation', { name: 'Navegación principal' }).length,
    ).toBeGreaterThan(0);
  });

  it('login: valida en español y, al entrar, vuelve a donde iba', async () => {
    const usuario = userEvent.setup();
    const fetch = apiFalsa({
      'POST /auth/refresh': SIN_SESION,
      'POST /auth/login': () => json(200, sesionDe()),
      'GET /negocio': () => json(200, sesionDe().negocio),
    });
    renderApp('/ajustes');
    await usuario.click(await screen.findByRole('link', { name: 'Ya tengo cuenta' }));

    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Escribe tu correo.')).toBeInTheDocument();
    expect(screen.getByText('Escribe tu contraseña.')).toBeInTheDocument();

    await usuario.type(screen.getByLabelText('Correo'), '  Rosa@Colmado.DO ');
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-segura');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('heading', { name: 'Ajustes' })).toBeInTheDocument();
    expect(cuerpoEnviado(fetch, 'POST /auth/login')).toEqual({
      email: 'rosa@colmado.do',
      password: 'clave-segura',
    });
  });

  it('login: muestra el error de la API', async () => {
    const usuario = userEvent.setup();
    apiFalsa({
      'POST /auth/refresh': SIN_SESION,
      'POST /auth/login': () =>
        json(401, {
          statusCode: 401,
          code: 'CREDENCIALES_INVALIDAS',
          message: 'El correo o la contraseña no coinciden.',
        }),
    });
    renderApp('/entrar');

    await usuario.type(await screen.findByLabelText('Correo'), 'rosa@colmado.do');
    await usuario.type(screen.getByLabelText('Contraseña'), 'equivocada');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El correo o la contraseña no coinciden.',
    );
  });

  it('registro: crea el negocio y entra a Inicio', async () => {
    const usuario = userEvent.setup();
    const fetch = apiFalsa({
      'POST /auth/refresh': SIN_SESION,
      'POST /auth/registro': () => json(201, sesionDe()),
    });
    renderApp('/registro');

    await usuario.type(await screen.findByLabelText('Nombre del negocio'), 'Colmado Doña Rosa');
    await usuario.type(screen.getByLabelText('Tu nombre'), 'Rosa Peña');
    await usuario.type(screen.getByLabelText('Correo'), 'rosa@colmado.do');
    await usuario.type(screen.getByLabelText('Contraseña'), 'corta');
    await usuario.click(screen.getByRole('button', { name: 'Crear mi negocio' }));
    expect(await screen.findByText('Usa al menos 8 caracteres.')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/auth/registro'),
      expect.anything(),
    );

    await usuario.type(screen.getByLabelText('Contraseña'), '-y-segura');
    await usuario.click(screen.getByRole('button', { name: 'Crear mi negocio' }));

    expect(await screen.findByRole('heading', { name: '¡Hola, Rosa!' })).toBeInTheDocument();
  });

  it('registro: si el correo ya existe, lo marca en el campo', async () => {
    const usuario = userEvent.setup();
    apiFalsa({
      'POST /auth/refresh': SIN_SESION,
      'POST /auth/registro': () =>
        json(409, {
          statusCode: 409,
          code: 'EMAIL_EN_USO',
          message: 'Ya hay una cuenta con ese correo.',
        }),
    });
    renderApp('/registro');

    await usuario.type(await screen.findByLabelText('Nombre del negocio'), 'Colmado');
    await usuario.type(screen.getByLabelText('Tu nombre'), 'Rosa');
    await usuario.type(screen.getByLabelText('Correo'), 'rosa@colmado.do');
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-segura');
    await usuario.click(screen.getByRole('button', { name: 'Crear mi negocio' }));

    expect(await screen.findByText('Ya hay una cuenta con ese correo.')).toBeInTheDocument();
    expect(screen.getByLabelText('Correo')).toHaveAttribute('aria-invalid', 'true');
  });
});
