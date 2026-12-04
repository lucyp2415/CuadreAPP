import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSesion } from '../features/auth/sesion';
import { apiFalsa, json, NEGOCIO, reiniciarSesion, sesionDe } from '../test/api-falsa';
import { api, ErrorApi, refrescarSesion } from './api';

function cabecera(init: RequestInit | undefined, nombre: string): string | undefined {
  return (init?.headers as Record<string, string> | undefined)?.[nombre];
}

describe('api()', () => {
  beforeEach(() => {
    reiniciarSesion();
    useSesion.getState().establecer({ ...sesionDe(), accessToken: 'vencido' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('manda el access token y la cookie (credentials: include)', async () => {
    const fetch = apiFalsa({ 'GET /negocio': () => json(200, NEGOCIO) });
    useSesion.setState({ accessToken: 'vigente' });

    await expect(api('/negocio')).resolves.toEqual(NEGOCIO);

    const [, init] = fetch.mock.calls[0] ?? [];
    expect(cabecera(init, 'Authorization')).toBe('Bearer vigente');
    expect(init?.credentials).toBe('include');
  });

  it('si el token venció, refresca la sesión una vez y repite la petición', async () => {
    const fetch = apiFalsa({
      'GET /negocio': (init) =>
        cabecera(init, 'Authorization') === 'Bearer nuevo'
          ? json(200, NEGOCIO)
          : json(401, { statusCode: 401, code: 'SESION_VENCIDA', message: 'Venció' }),
      'POST /auth/refresh': () => json(200, { ...sesionDe(), accessToken: 'nuevo' }),
    });

    await expect(api('/negocio')).resolves.toEqual(NEGOCIO);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(useSesion.getState().accessToken).toBe('nuevo');
  });

  it('si el refresh falla, cierra la sesión y lanza el error en español', async () => {
    apiFalsa({
      'GET /negocio': () =>
        json(401, {
          statusCode: 401,
          code: 'NO_AUTENTICADO',
          message: 'Inicia sesión para continuar.',
        }),
      'POST /auth/refresh': () =>
        json(401, { statusCode: 401, code: 'SESION_VENCIDA', message: 'Venció' }),
    });

    const error = await api('/negocio').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorApi);
    expect(error).toMatchObject({
      code: 'NO_AUTENTICADO',
      message: 'Inicia sesión para continuar.',
    });
    expect(useSesion.getState()).toMatchObject({ estado: 'anonimo', accessToken: null });
  });

  it('las rutas públicas no intentan refrescar', async () => {
    const fetch = apiFalsa({
      'POST /auth/login': () =>
        json(401, { statusCode: 401, code: 'CREDENCIALES_INVALIDAS', message: 'No coinciden.' }),
    });

    await expect(
      api('/auth/login', { method: 'POST', body: {}, publica: true }),
    ).rejects.toMatchObject({
      code: 'CREDENCIALES_INVALIDAS',
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('sin internet da un mensaje claro', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(api('/negocio')).rejects.toMatchObject({ code: 'SIN_CONEXION' });
  });

  it('varias peticiones que vencen a la vez comparten un solo refresh (cada refresh rota el token)', async () => {
    const fetch = apiFalsa({
      'POST /auth/refresh': () => json(200, { ...sesionDe(), accessToken: 'nuevo' }),
    });

    await Promise.all([refrescarSesion(), refrescarSesion(), refrescarSesion()]);

    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
