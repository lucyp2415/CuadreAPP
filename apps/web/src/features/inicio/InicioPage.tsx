import { useSesion } from '../auth/sesion';

/** Inicio provisional: el balance del día llega en la Fase 6. */
export function InicioPage() {
  const usuario = useSesion((s) => s.usuario);
  const negocio = useSesion((s) => s.negocio);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-etiqueta text-ink-muted">{negocio?.nombre}</p>
      <h1 className="text-titulo-1">¡Hola, {usuario?.nombre.split(' ')[0]}!</h1>
      <p className="text-cuerpo text-ink-muted">Aquí vas a ver el balance de hoy.</p>
    </div>
  );
}
