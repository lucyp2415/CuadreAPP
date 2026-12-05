import { LogOut } from 'lucide-react';
import { Button } from '../../components/ui';
import { cn } from '../../lib/cn';
import { NOMBRE_ROL, useCerrarSesion } from './cerrar-sesion';
import { useSesion } from './sesion';

/**
 * Quién está usando Cuadre y el botón para salir o cambiar de usuario. Va al pie de la barra
 * lateral (escritorio) y en "Más" (celular).
 */
export function CuentaActual({ className }: { className?: string }) {
  const usuario = useSesion((s) => s.usuario);
  const { saliendo, cerrar } = useCerrarSesion();
  if (!usuario) return null;
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <p className="min-w-0 px-1 text-sm text-ink-muted">
        Entraste como <span className="font-semibold text-ink">{usuario.nombre}</span> (
        {NOMBRE_ROL[usuario.rol]})
      </p>
      <Button variant="secondary" block disabled={saliendo} onClick={cerrar}>
        <LogOut size={20} strokeWidth={1.75} aria-hidden />
        {saliendo ? 'Cerrando sesión…' : 'Cerrar sesión / cambiar usuario'}
      </Button>
    </div>
  );
}
