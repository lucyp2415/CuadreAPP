import { Link } from 'react-router';
import { CuadreSimbolo, ThemeToggle } from '../../components/ui';

/** Portada provisional de la Fase 0; el registro y el login llegan en la Fase 1. */
export function BienvenidaPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
      <ThemeToggle className="absolute top-4 right-4" />
      <CuadreSimbolo size={80} title="Cuadre" />
      <div className="flex flex-col gap-2">
        <h1 className="text-titulo-1">cuadre</h1>
        <p className="text-cuerpo text-ink-muted">Tu negocio, cuadrado.</p>
      </div>
      {import.meta.env.DEV && (
        <Link to="/dev/ui" className="text-etiqueta text-info underline underline-offset-4">
          Ver catálogo de componentes
        </Link>
      )}
    </main>
  );
}
