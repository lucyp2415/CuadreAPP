import { API_URL } from './env';

/** URL completa de una foto (`imagenUrl` viene relativa a la API: `/fotos/<nombre>.jpg`). */
export function urlFoto(imagenUrl: string | null | undefined): string | null {
  if (!imagenUrl) return null;
  return /^https?:\/\//.test(imagenUrl) ? imagenUrl : `${API_URL}${imagenUrl}`;
}

/** Lado mayor de la foto guardada: nítida en el catálogo y liviana (~100–250 KB). */
export const LADO_FOTO = 1000;

/**
 * Reduce la foto en el navegador antes de subirla: JPEG de hasta 1000 px por lado, sin datos
 * de ubicación (al redibujarla se pierden los metadatos de la cámara). Las fotos del celular
 * pesan varios MB; así suben rápido aunque el internet esté lento.
 */
export async function reducirFoto(archivo: Blob): Promise<Blob> {
  let imagen: ImageBitmap;
  try {
    // `from-image`: respeta si la foto se tomó con el celular de lado.
    imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No pudimos abrir esa foto. Prueba con otra (JPG o PNG).');
  }
  const escala = Math.min(1, LADO_FOTO / Math.max(imagen.width, imagen.height));
  const ancho = Math.max(1, Math.round(imagen.width * escala));
  const alto = Math.max(1, Math.round(imagen.height * escala));

  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador no puede preparar la foto.');
  // Fondo blanco: un PNG con transparencia no queda negro en JPEG.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ancho, alto);
  ctx.drawImage(imagen, 0, 0, ancho, alto);
  imagen.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('No pudimos preparar la foto. Intenta de nuevo.'));
      },
      'image/jpeg',
      0.85,
    );
  });
}
