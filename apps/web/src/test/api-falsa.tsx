import type { NegocioDatos, SesionRespuesta } from '@cuadre/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { rutas } from '../app/router';
import { useSesion } from '../features/auth/sesion';

export const NEGOCIO: NegocioDatos = {
  id: 'neg-1',
  nombre: 'Colmado Doña Rosa',
  rnc: null,
  telefono: null,
  direccion: null,
  preciosIncluyenItbis: true,
  permitirVentaSinStock: true,
  diasCambio: 5,
  usaFiado: true,
};

export function sesionDe(rol: 'DUENO' | 'CAJERO' = 'DUENO'): SesionRespuesta {
  return {
    accessToken: 'token-1',
    usuario: { id: 'usr-1', nombre: 'Rosa Peña', email: 'rosa@colmado.do', rol },
    negocio: NEGOCIO,
  };
}

/** Recibe el `init` del fetch y la URL completa (para leer la query). */
type Manejador = (init: RequestInit | undefined, url: URL) => Response | Promise<Response>;

export function json(status: number, cuerpo?: unknown): Response {
  return new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Sustituye `fetch` por una API falsa: `'POST /auth/login'` → manejador.
 * Las rutas sin manejador responden 404. Devuelve el mock para revisar las llamadas.
 */
type Url = string | URL | Request;

function aUrl(url: Url): URL {
  return new URL(typeof url === 'string' ? url : url instanceof URL ? url.href : url.url);
}

/** `'GET /negocio'` a partir de la URL completa (sin el prefijo /api ni la query). */
function claveDe(url: Url, init: RequestInit | undefined): string {
  return `${init?.method ?? 'GET'} ${aUrl(url).pathname.replace(/^\/api/, '')}`;
}

export function apiFalsa(manejadores: Record<string, Manejador>) {
  const mock = vi.fn(async (url: Url, init?: RequestInit) => {
    const manejador = manejadores[claveDe(url, init)];
    return manejador
      ? manejador(init, aUrl(url))
      : json(404, { statusCode: 404, code: 'NO_ENCONTRADO', message: 'No existe' });
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

/** Cuerpo JSON enviado en la primera llamada a una ruta (`'PATCH /negocio'`). */
export function cuerpoEnviado(mock: ReturnType<typeof apiFalsa>, clave: string): unknown {
  const llamada = mock.mock.calls.find(([url, init]) => claveDe(url, init) === clave);
  const body = llamada?.[1]?.body;
  return typeof body === 'string' ? JSON.parse(body) : undefined;
}

export function reiniciarSesion(): void {
  useSesion.setState({ estado: 'iniciando', accessToken: null, usuario: null, negocio: null });
}

/** Monta la app completa (rutas reales) en una ruta inicial. */
export function renderApp(ruta: string) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, queryClient };
}
