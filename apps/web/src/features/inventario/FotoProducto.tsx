import { ImagePlus, Trash2 } from 'lucide-react';
import { useId, useRef } from 'react';
import { Aviso, Button } from '../../components/ui';

export interface FotoProductoProps {
  nombre: string;
  /** URL para mostrar la foto (la del servidor o una vista previa local); `null` = sin foto. */
  src: string | null;
  ocupado?: boolean;
  textoOcupado?: string;
  error?: string | null;
  onElegir: (archivo: File) => void;
  onQuitar: () => void;
}

function iniciales(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((palabra) => palabra.charAt(0).toUpperCase())
    .join('');
}

/**
 * Foto del producto: vista previa y botones para elegirla (galería o cámara en el celular) o
 * quitarla. No sube nada por su cuenta: avisa con `onElegir` / `onQuitar`.
 */
export function FotoProducto({
  nombre,
  src,
  ocupado = false,
  textoOcupado = 'Subiendo foto…',
  error,
  onElegir,
  onQuitar,
}: FotoProductoProps) {
  const entrada = useRef<HTMLInputElement>(null);
  const idEntrada = useId();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        {src ? (
          <img
            src={src}
            alt={`Foto de ${nombre || 'el producto'}`}
            className="aspect-square w-28 shrink-0 rounded-md border border-line object-cover sm:w-36"
          />
        ) : (
          <span
            aria-hidden
            className="flex aspect-square w-28 shrink-0 items-center justify-center rounded-md bg-brand-soft text-titulo-1 text-brand-ink sm:w-36"
          >
            {iniciales(nombre) || <ImagePlus size={32} strokeWidth={1.5} />}
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <input
            ref={entrada}
            id={idEntrada}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              const archivo = e.target.files?.[0];
              // Se limpia para que elegir la misma foto otra vez también avise.
              e.target.value = '';
              if (archivo) onElegir(archivo);
            }}
          />
          <Button
            variant="secondary"
            disabled={ocupado}
            onClick={() => {
              entrada.current?.click();
            }}
          >
            <ImagePlus size={20} strokeWidth={1.75} aria-hidden />
            {ocupado ? textoOcupado : src ? 'Cambiar foto' : 'Agregar foto'}
          </Button>
          {src && !ocupado && (
            <Button variant="secondary" onClick={onQuitar}>
              <Trash2 size={20} strokeWidth={1.75} aria-hidden />
              Quitar foto
            </Button>
          )}
        </div>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
    </div>
  );
}
