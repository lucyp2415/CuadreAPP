import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { CuadreSimbolo, ThemeToggle } from '../../components/ui';

/** Marco común de bienvenida, registro y login. */
export function PantallaAuth({
  titulo,
  subtitulo,
  children,
}: {
  titulo: string;
  subtitulo?: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 py-4">
      <header className="flex items-center justify-between">
        <Link to="/bienvenida" className="flex min-h-12 items-center gap-2 rounded-md">
          <CuadreSimbolo size={32} />
          <span className="text-titulo-2">cuadre</span>
        </Link>
        <ThemeToggle />
      </header>
      <main className="flex flex-1 flex-col justify-center gap-6 py-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-titulo-1">{titulo}</h1>
          {subtitulo && <p className="text-cuerpo text-ink-muted">{subtitulo}</p>}
        </div>
        {children}
      </main>
    </div>
  );
}
