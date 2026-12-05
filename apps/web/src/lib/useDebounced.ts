import { useEffect, useState } from 'react';

/** Devuelve `valor` cuando lleva `ms` sin cambiar (p. ej. para no buscar en cada tecla). */
export function useDebounced<T>(valor: T, ms = 300): T {
  const [retrasado, setRetrasado] = useState(valor);
  useEffect(() => {
    const id = setTimeout(() => {
      setRetrasado(valor);
    }, ms);
    return () => {
      clearTimeout(id);
    };
  }, [valor, ms]);
  return retrasado;
}
