import type { ApiError, SesionRespuesta } from '@cuadre/shared';
import { useSesion } from '../features/auth/sesion';
import { API_URL } from './env';

/** Error de la API con el `code` estable y el mensaje en español listo para mostrar. */
export class ErrorApi extends Error implements ApiError {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ErrorApi';
  }
}

const SIN_CONEXION = new ErrorApi(
  0,
  'SIN_CONEXION',
  'No pudimos conectar con Cuadre. Revisa tu internet e intenta de nuevo.',
);

function esApiError(valor: unknown): valor is ApiError {
  return (
    typeof valor === 'object' &&
    valor !== null &&
    'code' in valor &&
    'message' in valor &&
    typeof valor.code === 'string' &&
    typeof valor.message === 'string'
  );
}

async function aError(res: Response): Promise<ErrorApi> {
  const cuerpo: unknown = await res.json().catch(() => null);
  if (esApiError(cuerpo)) return new ErrorApi(res.status, cuerpo.code, cuerpo.message);
  return new ErrorApi(
    res.status,
    'ERROR_INTERNO',
    'Algo salió mal. Intenta de nuevo en un momento.',
  );
}

async function enviar(ruta: string, init: RequestInit): Promise<Response> {
  try {
    // credentials: la cookie httpOnly del refresh token solo viaja a /api/auth/*.
    return await fetch(`${API_URL}${ruta}`, { ...init, credentials: 'include' });
  } catch {
    throw SIN_CONEXION;
  }
}

let refrescoEnCurso: Promise<SesionRespuesta | null> | null = null;

/**
 * Pide un access token nuevo con la cookie del refresh token y actualiza la sesión.
 * Devuelve `null` si la sesión ya no sirve. Una sola petición a la vez: en la pestaña
 * (promesa compartida) y entre pestañas (Web Locks), porque cada refresh rota el token
 * y usar dos veces el mismo cierra todas las sesiones.
 */
export function refrescarSesion(): Promise<SesionRespuesta | null> {
  refrescoEnCurso ??= (async () => {
    const pedir = async (): Promise<SesionRespuesta | null> => {
      const res = await enviar('/auth/refresh', { method: 'POST' }).catch(() => null);
      return res?.ok ? ((await res.json()) as SesionRespuesta) : null;
    };
    const sesion =
      typeof navigator !== 'undefined' && 'locks' in navigator
        ? await navigator.locks.request('cuadre-refresh', pedir)
        : await pedir();
    if (sesion) useSesion.getState().establecer(sesion);
    else useSesion.getState().cerrar();
    return sesion;
  })().finally(() => {
    refrescoEnCurso = null;
  });
  return refrescoEnCurso;
}

export interface OpcionesApi {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  /** Rutas públicas (login, registro): no mandan token ni intentan refrescar. */
  publica?: boolean;
  signal?: AbortSignal;
}

/**
 * Llama a la API de Cuadre. Manda el access token y, si venció (401), refresca la sesión
 * una vez y repite la petición. Lanza `ErrorApi` con el mensaje en español.
 */
export async function api<T>(ruta: string, opciones: OpcionesApi = {}): Promise<T> {
  const { method = 'GET', body, publica = false, signal } = opciones;

  // Un FormData (archivos) va tal cual: el navegador pone el Content-Type con su separador.
  const esFormulario = body instanceof FormData;
  const hacer = (token: string | null) => {
    const headers: Record<string, string> = {};
    if (body !== undefined && !esFormulario) headers['Content-Type'] = 'application/json';
    if (token && !publica) headers.Authorization = `Bearer ${token}`;
    return enviar(ruta, {
      method,
      headers,
      body: body === undefined ? undefined : esFormulario ? body : JSON.stringify(body),
      signal,
    });
  };

  let res = await hacer(useSesion.getState().accessToken);
  if (res.status === 401 && !publica) {
    const sesion = await refrescarSesion();
    if (sesion) res = await hacer(sesion.accessToken);
  }
  if (!res.ok) throw await aError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
