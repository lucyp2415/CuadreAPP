import { NavLink } from 'react-router';
import { cn } from '../../lib/cn';
import { CuadreSimbolo } from './CuadreSimbolo';
import { DESTINOS } from './navegacion';

export interface SideNavProps {
  /** Nombre del negocio, debajo del logo. */
  negocio?: string;
  /** Contenido al pie de la barra (quién entró y cerrar sesión). */
  pie?: React.ReactNode;
  /** Fija a la izquierda y visible solo en ≥1024px. Desactívalo para mostrarla en línea. */
  fixed?: boolean;
  className?: string;
}

/** Barra lateral para pantallas ≥ 1024px (sección 6). Mismos destinos que `BottomNav`. */
export function SideNav({ negocio, pie, fixed = true, className }: SideNavProps) {
  return (
    <nav
      aria-label="Navegación principal"
      className={cn(
        'flex w-64 flex-col gap-6 border-r border-line bg-surface-raised p-4',
        fixed && 'fixed inset-y-0 left-0 z-10 hidden lg:flex',
        className,
      )}
    >
      <div className="flex items-center gap-3 px-2">
        <CuadreSimbolo size={36} />
        <div className="min-w-0">
          <p className="text-titulo-2">cuadre</p>
          {negocio && <p className="truncate text-sm text-ink-muted">{negocio}</p>}
        </div>
      </div>
      <ul className="flex flex-col gap-1">
        {DESTINOS.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex min-h-12 items-center gap-3 rounded-md px-3 text-cuerpo transition',
                  isActive
                    ? 'bg-brand-soft font-semibold text-brand-ink'
                    : 'text-ink-muted hover:bg-surface-sunken hover:text-ink',
                )
              }
            >
              <Icon size={24} strokeWidth={1.75} aria-hidden />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
      {pie && <div className="mt-auto border-t border-line pt-4">{pie}</div>}
    </nav>
  );
}
