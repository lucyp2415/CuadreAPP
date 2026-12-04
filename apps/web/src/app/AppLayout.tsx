import { Outlet } from 'react-router';
import { BottomNav, SideNav } from '../components/ui';
import { useSesion } from '../features/auth/sesion';

/** Marco de las pantallas del negocio: navegación inferior en móvil, lateral en ≥ 1024px. */
export function AppLayout() {
  const negocio = useSesion((s) => s.negocio);
  return (
    <div className="min-h-dvh lg:pl-64">
      <SideNav negocio={negocio?.nombre} />
      <main className="mx-auto w-full max-w-3xl px-4 pt-4 pb-24 sm:px-6 lg:pt-8 lg:pb-8">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}
