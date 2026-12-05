import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception';

interface Limite {
  max: number;
  ventanaMs: number;
}

/** Intentos fallidos permitidos por correo: frena que adivinen la contraseña de una cuenta. */
export const LIMITE_POR_CORREO: Limite = { max: 5, ventanaMs: 15 * 60_000 };
/** Intentos fallidos permitidos por IP: frena que prueben muchas cuentas desde un mismo lugar. */
export const LIMITE_POR_IP: Limite = { max: 20, ventanaMs: 15 * 60_000 };

/** Por encima de esta cantidad de claves se barren las vencidas (cota de memoria). */
const CLAVES_ANTES_DE_BARRER = 10_000;

/** Error 429 que lleva los segundos de espera para la cabecera `Retry-After`. */
export class DemasiadosIntentosException extends AppException {
  constructor(readonly segundos: number) {
    const minutos = Math.max(1, Math.ceil(segundos / 60));
    super(
      HttpStatus.TOO_MANY_REQUESTS,
      'DEMASIADOS_INTENTOS',
      `Hubo demasiados intentos fallidos. Espera ${String(minutos)} ${minutos === 1 ? 'minuto' : 'minutos'} y vuelve a intentarlo.`,
    );
  }
}

/**
 * Limita los intentos de login fallidos con una ventana deslizante en memoria.
 * Solo cuentan los fallos; entrar bien borra los fallos de ese correo.
 *
 * Vive en memoria del proceso: sirve con una sola instancia de la API (Railway por defecto).
 * Con varias réplicas habría que moverlo a un almacén compartido (p. ej. Redis).
 */
@Injectable()
export class LimiteIntentosService {
  private readonly fallos = new Map<string, number[]>();

  /** Lanza 429 si el correo o la IP ya pasaron su límite. Llamar antes de revisar la contraseña. */
  verificar(ip: string | undefined, email: string): void {
    const ahora = Date.now();
    const esperas = [
      this.espera(`correo:${email}`, LIMITE_POR_CORREO, ahora),
      ip ? this.espera(`ip:${ip}`, LIMITE_POR_IP, ahora) : 0,
    ];
    const ms = Math.max(...esperas);
    if (ms > 0) throw new DemasiadosIntentosException(Math.ceil(ms / 1000));
  }

  registrarFallo(ip: string | undefined, email: string): void {
    const ahora = Date.now();
    if (this.fallos.size > CLAVES_ANTES_DE_BARRER) this.barrer(ahora);
    this.anotar(`correo:${email}`, LIMITE_POR_CORREO, ahora);
    if (ip) this.anotar(`ip:${ip}`, LIMITE_POR_IP, ahora);
  }

  /** Entró bien: se olvidan los fallos de ese correo (los de la IP siguen contando). */
  registrarExito(email: string): void {
    this.fallos.delete(`correo:${email}`);
  }

  private vigentes(clave: string, { ventanaMs }: Limite, ahora: number): number[] {
    const lista = (this.fallos.get(clave) ?? []).filter((t) => ahora - t < ventanaMs);
    if (lista.length === 0) this.fallos.delete(clave);
    else this.fallos.set(clave, lista);
    return lista;
  }

  /** Milisegundos que faltan para poder intentar de nuevo (0 si se puede ya). */
  private espera(clave: string, limite: Limite, ahora: number): number {
    const lista = this.vigentes(clave, limite, ahora);
    if (lista.length < limite.max) return 0;
    // Se libera un cupo cuando vence el fallo que deja la cuenta justo en el máximo.
    const liberador = lista[lista.length - limite.max] ?? ahora;
    return liberador + limite.ventanaMs - ahora;
  }

  private anotar(clave: string, limite: Limite, ahora: number): void {
    const lista = this.vigentes(clave, limite, ahora);
    lista.push(ahora);
    // No hace falta recordar más fallos que el máximo.
    this.fallos.set(clave, lista.slice(-limite.max));
  }

  private barrer(ahora: number): void {
    const ventana = Math.max(LIMITE_POR_CORREO.ventanaMs, LIMITE_POR_IP.ventanaMs);
    for (const [clave, lista] of this.fallos) {
      if (lista.every((t) => ahora - t >= ventana)) this.fallos.delete(clave);
    }
  }
}
