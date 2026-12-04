/** Secciones de la navegación que llegan en fases siguientes. */
export function ProximamentePage({ titulo }: { titulo: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-titulo-1">{titulo}</h1>
      <p className="text-cuerpo text-ink-muted">Esta sección llega pronto.</p>
    </div>
  );
}
