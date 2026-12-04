import { randomBytes, scrypt, type ScryptOptions, timingSafeEqual } from 'node:crypto';

/**
 * Hash de contraseñas con scrypt (incluido en Node, sin dependencias nativas).
 * Formato guardado: `scrypt$N$r$p$sal$hash` (sal y hash en base64url), así se pueden subir
 * los parámetros más adelante sin invalidar las contraseñas existentes.
 */
const N = 2 ** 15;
const R = 8;
const P = 1;
const LARGO_CLAVE = 64;
const LARGO_SAL = 16;

function derivar(password: string, sal: Buffer, opciones: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // maxmem: scrypt usa 128 * N * r bytes; se deja holgura sobre el mínimo.
    scrypt(
      password.normalize('NFKC'),
      sal,
      LARGO_CLAVE,
      { ...opciones, maxmem: 256 * (opciones.N ?? N) * (opciones.r ?? R) },
      (error, clave) => {
        if (error) reject(error);
        else resolve(clave);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const sal = randomBytes(LARGO_SAL);
  const clave = await derivar(password, sal, { N, r: R, p: P });
  return ['scrypt', N, R, P, sal.toString('base64url'), clave.toString('base64url')].join('$');
}

export async function verificarPassword(password: string, guardado: string): Promise<boolean> {
  const [algoritmo, n, r, p, sal, hash] = guardado.split('$');
  if (algoritmo !== 'scrypt' || !n || !r || !p || !sal || !hash) return false;

  const esperado = Buffer.from(hash, 'base64url');
  const clave = await derivar(password, Buffer.from(sal, 'base64url'), {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return clave.length === esperado.length && timingSafeEqual(clave, esperado);
}

/**
 * Hash de una contraseña que nadie tiene. Se verifica contra él cuando el correo no existe,
 * para que la respuesta tarde lo mismo y no delate qué correos están registrados.
 */
let hashSenuelo: Promise<string> | undefined;
export function obtenerHashSenuelo(): Promise<string> {
  hashSenuelo ??= hashPassword(randomBytes(16).toString('hex'));
  return hashSenuelo;
}
