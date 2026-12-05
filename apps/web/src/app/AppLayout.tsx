import { Outlet, useMatch } from 'react-router';
import { cn } from '../lib/cn';
import { BottomNav, SideNav } from '../components/ui';
import { CuentaActual } from '../features/auth/CuentaActual';
import { useSesion } from '../features/auth/sesion';

/** Marco de las pantallas del negocio: navegación inferior en móvil, lateral en ≥ 1024px. */
export function AppLayout() {
  const negocio = useSesion((s) => s.negocio);
  // Vender usa todo el ancho en escritorio: productos y carrito lado a lado.
  const ancha = useMatch('/vender') !== null;
  return (
    <div className="min-h-dvh lg:pl-64">
      <SideNav negocio={negocio?.nombre} pie={<CuentaActual />} />
      <main
        className={cn(
          'mx-auto w-full max-w-3xl px-4 pt-4 pb-24 sm:px-6 lg:pt-8 lg:pb-8',
          ancha && 'lg:max-w-none lg:px-8',
        )}
      >
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}
