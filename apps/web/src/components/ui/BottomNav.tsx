import { NavLink } from 'react-router';
import { cn } from '../../lib/cn';
import { DESTINOS } from './navegacion';

export interface BottomNavProps {
  /** Fija abajo y oculta en ≥1024px (allí va la barra lateral). Desactívalo para mostrarla en línea. */
  fixed?: boolean;
  className?: string;
}

/** Navegación inferior en móvil (sección 6): Inicio · Vender · Movimientos · Inventario · Más. */
export function BottomNav({ fixed = true, className }: BottomNavProps) {
  return (
    <nav
      aria-label="Navegación principal"
      className={cn(
        'border-t border-line bg-surface-raised pb-[env(safe-area-inset-bottom)]',
        fixed && 'fixed inset-x-0 bottom-0 z-10 lg:hidden',
        className,
      )}
    >
      <ul className="grid grid-cols-5">
        {DESTINOS.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  // Etiquetas a 12px (text-nota): a 390px "Movimientos" no cabe a 14px (decidido en la Fase 2).
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-nota font-semibold transition',
                  isActive ? 'text-brand-ink' : 'text-ink-muted hover:text-ink',
                )
              }
            >
              <Icon size={24} strokeWidth={1.75} aria-hidden />
              <span className="truncate">{label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
