import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { CuadreSimbolo } from '../../components/ui';
import { restaurarSesion } from './auth-api';
import { useSesion } from './sesion';

/** Pantalla mientras se recupera la sesión al abrir la app. */
function Cargando() {
  return (
    <div className="flex min-h-dvh items-center justify-center" role="status">
      <CuadreSimbolo size={56} className="animate-pulse" />
      <span className="sr-only">Cargando…</span>
    </div>
  );
}

/** Raíz de la app: intenta recuperar la sesión (cookie del refresh) antes de pintar rutas. */
export function RaizSesion() {
  const estado = useSesion((s) => s.estado);
  useEffect(() => {
    void restaurarSesion();
  }, []);
  return estado === 'iniciando' ? <Cargando /> : <Outlet />;
}

/** Rutas del negocio: sin sesión, manda a la bienvenida y recuerda a dónde iba. */
export function RequiereSesion() {
  const estado = useSesion((s) => s.estado);
  const ubicacion = useLocation();
  if (estado !== 'autenticado') {
    return <Navigate to="/bienvenida" replace state={{ desde: ubicacion.pathname }} />;
  }
  return <Outlet />;
}

/** Bienvenida, registro y login: con sesión abierta no tienen sentido. */
export function SoloSinSesion() {
  const estado = useSesion((s) => s.estado);
  const ubicacion = useLocation();
  if (estado === 'autenticado') {
    const desde = (ubicacion.state as { desde?: unknown } | null)?.desde;
    return <Navigate to={typeof desde === 'string' ? desde : '/'} replace />;
  }
  return <Outlet />;
}
