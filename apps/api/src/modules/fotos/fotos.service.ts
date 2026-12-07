import { randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../../common/errors/app.exception';
import type { Env } from '../../config/env';

/** Tamaño máximo de una foto ya reducida por la web (la web la manda de ~100–300 KB). */
export const FOTO_BYTES_MAXIMOS = 3 * 1024 * 1024;

/** Nombre de archivo de una foto: 32 letras y números al azar + `.jpg`. */
export const NOMBRE_FOTO = /^[a-z0-9]{32}\.jpg$/;

/** Prefijo de `imagenUrl`: la ruta de la foto relativa a la API (`/api`). */
export const PREFIJO_URL = '/fotos/';

/** Un JPEG siempre empieza con FF D8 FF. */
function esJpeg(datos: Buffer): boolean {
  return datos.length > 3 && datos[0] === 0xff && datos[1] === 0xd8 && datos[2] === 0xff;
}

/**
 * Guarda las fotos de productos en disco (`FOTOS_DIR`; en Railway, el volumen de la api).
 * Cada foto nueva lleva un nombre nuevo al azar: así el navegador puede guardarla para siempre
 * en caché y nadie adivina las de otro negocio.
 */
@Injectable()
export class FotosService {
  private readonly logger = new Logger(FotosService.name);
  readonly carpeta: string;

  constructor(config: ConfigService<Env, true>) {
    this.carpeta = resolve(config.get('FOTOS_DIR', { infer: true }));
  }

  /** Guarda la foto y devuelve su `imagenUrl` (`/fotos/<nombre>.jpg`). */
  async guardar(datos: Buffer): Promise<string> {
    if (datos.length > FOTO_BYTES_MAXIMOS) {
      throw new AppException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'FOTO_MUY_GRANDE',
        'La foto es demasiado pesada. Prueba con otra.',
      );
    }
    if (!esJpeg(datos)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        'FOTO_INVALIDA',
        'Ese archivo no es una foto que podamos usar. Prueba con una foto JPG o PNG.',
      );
    }
    const nombre = `${randomBytes(16).toString('hex')}.jpg`;
    await mkdir(this.carpeta, { recursive: true });
    await writeFile(join(this.carpeta, nombre), datos);
    return `${PREFIJO_URL}${nombre}`;
  }

  /** Ruta en disco de una foto, o `null` si el nombre no es de una foto nuestra. */
  ruta(nombre: string): string | null {
    return NOMBRE_FOTO.test(nombre) ? join(this.carpeta, nombre) : null;
  }

  /** Borra la foto de una `imagenUrl` vieja. Si ya no está, no pasa nada. */
  async borrar(imagenUrl: string | null): Promise<void> {
    if (!imagenUrl?.startsWith(PREFIJO_URL)) return;
    const ruta = this.ruta(imagenUrl.slice(PREFIJO_URL.length));
    if (!ruta) return;
    try {
      await unlink(ruta);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.logger.warn(`No se pudo borrar ${ruta}: ${String(error)}`);
      }
    }
  }
}
