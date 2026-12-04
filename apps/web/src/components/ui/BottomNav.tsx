import {
  ArrowLeftRight,
  Ellipsis,
  House,
  type LucideIcon,
  Package,
  ShoppingCart,
} from 'lucide-react';
import { NavLink } from 'react-router';
import { cn } from '../../lib/cn';

interface Destino {
  to: string;
  label: string;
  icon: LucideIcon;
}

/** Navegación inferior en móvil (sección 6): Inicio · Vender · Movimientos · Inventario · Más. */
const DESTINOS: readonly Destino[] = [
  { to: '/', label: 'Inicio', icon: House },
  { to: '/vender', label: 'Vender', icon: ShoppingCart },
  { to: '/movimientos', label: 'Movimientos', icon: ArrowLeftRight },
  { to: '/inventario', label: 'Inventario', icon: Package },
  { to: '/mas', label: 'Más', icon: Ellipsis },
];

export interface BottomNavProps {
  /** Fija abajo y oculta en ≥1024px (allí va la barra lateral). Desactívalo para mostrarla en línea. */
  fixed?: boolean;
  className?: string;
}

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
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-etiqueta transition',
                  isActive ? 'text-brand' : 'text-ink-muted hover:text-ink',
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
