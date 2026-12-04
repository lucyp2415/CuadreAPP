import type { Login, Registro, SesionRespuesta } from '@cuadre/shared';
import { api, refrescarSesion } from '../../lib/api';
import { useSesion } from './sesion';

export async function registrar(datos: Registro): Promise<SesionRespuesta> {
  const sesion = await api<SesionRespuesta>('/auth/registro', {
    method: 'POST',
    body: datos,
    publica: true,
  });
  useSesion.getState().establecer(sesion);
  return sesion;
}

export async function entrar(datos: Login): Promise<SesionRespuesta> {
  const sesion = await api<SesionRespuesta>('/auth/login', {
    method: 'POST',
    body: datos,
    publica: true,
  });
  useSesion.getState().establecer(sesion);
  return sesion;
}

/** Cierra la sesión en el servidor (revoca la cookie) y en memoria, aunque falle la red. */
export async function salir(): Promise<void> {
  try {
    await api('/auth/logout', { method: 'POST', publica: true });
  } finally {
    useSesion.getState().cerrar();
  }
}

/** Al abrir la app: recupera la sesión con la cookie del refresh token, si la hay. */
export async function restaurarSesion(): Promise<void> {
  if (useSesion.getState().estado !== 'iniciando') return;
  await refrescarSesion();
}
