import { useSyncExternalStore } from 'react';

/** `true` mientras la consulta CSS se cumpla (p. ej. `(min-width: 1024px)`); sigue los cambios. */
export function useMediaQuery(consulta: string): boolean {
  return useSyncExternalStore(
    (avisar) => {
      const mq = window.matchMedia(consulta);
      mq.addEventListener('change', avisar);
      return () => {
        mq.removeEventListener('change', avisar);
      };
    },
    () => window.matchMedia(consulta).matches,
    () => false,
  );
}

/** Escritorio y tableta horizontal: el mismo corte que la barra lateral (`lg`). */
export const ESCRITORIO = '(min-width: 1024px)';
