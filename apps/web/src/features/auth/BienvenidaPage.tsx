import { Link, useLocation } from 'react-router';
import { CuadreSimbolo, ThemeToggle } from '../../components/ui';
import { cn } from '../../lib/cn';

const boton =
  'inline-flex h-12 w-full items-center justify-center rounded-md px-5 text-base font-bold transition';

/** Pantalla 1 (sección 6): logo, lema y entrada a registro o login. */
export function BienvenidaPage() {
  // Si llegó aquí desde una pantalla protegida, al entrar vuelve a ella.
  const { state: estadoNavegacion } = useLocation() as { state: unknown };
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 py-4">
      <header className="flex justify-end">
        <ThemeToggle />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <CuadreSimbolo size={88} />
        <div className="flex flex-col gap-2">
          <h1 className="text-titulo-1">cuadre</h1>
          <p className="text-titulo-2">Tu negocio, cuadrado.</p>
          <p className="text-cuerpo text-ink-muted">
            Ventas, gastos, fiado, inventario y cuadre de caja desde tu celular.
          </p>
        </div>
      </main>
      <nav className="flex flex-col gap-3 pb-4" aria-label="Empezar">
        <Link
          to="/registro"
          state={estadoNavegacion}
          className={cn(boton, 'bg-brand text-on-brand hover:bg-brand-strong')}
        >
          Crear mi negocio
        </Link>
        <Link
          to="/entrar"
          state={estadoNavegacion}
          className={cn(boton, 'border border-line-strong text-ink hover:bg-surface-sunken')}
        >
          Ya tengo cuenta
        </Link>
        {import.meta.env.DEV && (
          <Link to="/dev/ui" className="py-2 text-center text-etiqueta text-info underline">
            Ver catálogo de componentes
          </Link>
        )}
      </nav>
    </div>
  );
}
