import { create } from 'zustand';

export type Tema = 'claro' | 'oscuro';

/** Clave de localStorage; index.html la lee antes de pintar para evitar parpadeo. */
export const CLAVE_TEMA = 'cuadre-tema';

function temaInicial(): Tema {
  try {
    const guardado = localStorage.getItem(CLAVE_TEMA);
    if (guardado === 'claro' || guardado === 'oscuro') return guardado;
  } catch {
    // localStorage puede no estar disponible (modo privado); se usa el del sistema.
  }
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'oscuro'
    : 'claro';
}

function aplicar(tema: Tema): void {
  document.documentElement.classList.toggle('dark', tema === 'oscuro');
}

interface TemaState {
  tema: Tema;
  setTema: (tema: Tema) => void;
  alternar: () => void;
}

export const useTema = create<TemaState>()((set, get) => ({
  tema: temaInicial(),
  setTema: (tema) => {
    aplicar(tema);
    try {
      localStorage.setItem(CLAVE_TEMA, tema);
    } catch {
      // Sin persistencia: el tema dura lo que dure la pestaña.
    }
    set({ tema });
  },
  alternar: () => {
    get().setTema(get().tema === 'oscuro' ? 'claro' : 'oscuro');
  },
}));
