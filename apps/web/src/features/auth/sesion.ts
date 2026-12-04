import type { NegocioDatos, SesionRespuesta, UsuarioSesion } from '@cuadre/shared';
import { create } from 'zustand';

/**
 * Sesión en memoria. El access token nunca se guarda en localStorage: al recargar la página
 * se pide uno nuevo con el refresh token de la cookie httpOnly (`restaurarSesion`).
 */
export type EstadoSesion = 'iniciando' | 'autenticado' | 'anonimo';

interface SesionState {
  estado: EstadoSesion;
  accessToken: string | null;
  usuario: UsuarioSesion | null;
  negocio: NegocioDatos | null;
  establecer: (sesion: SesionRespuesta) => void;
  actualizarNegocio: (negocio: NegocioDatos) => void;
  cerrar: () => void;
}

export const useSesion = create<SesionState>()((set) => ({
  estado: 'iniciando',
  accessToken: null,
  usuario: null,
  negocio: null,
  establecer: ({ accessToken, usuario, negocio }) => {
    set({ estado: 'autenticado', accessToken, usuario, negocio });
  },
  actualizarNegocio: (negocio) => {
    set({ negocio });
  },
  cerrar: () => {
    set({ estado: 'anonimo', accessToken: null, usuario: null, negocio: null });
  },
}));
