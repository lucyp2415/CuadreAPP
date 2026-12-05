import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { salir } from './auth-api';

export const NOMBRE_ROL = { DUENO: 'Dueño', CAJERO: 'Cajero' } as const;

/**
 * Cierra la sesión y lleva a "Entrar", listo para que entre otra persona (cambiar de usuario).
 * Borra la caché de datos para que nada del usuario anterior quede a la vista.
 */
export function useCerrarSesion() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [saliendo, setSaliendo] = useState(false);
  const cerrar = () => {
    setSaliendo(true);
    void salir().finally(() => {
      queryClient.clear();
      void navigate('/entrar', { replace: true });
    });
  };
  return { saliendo, cerrar };
}
