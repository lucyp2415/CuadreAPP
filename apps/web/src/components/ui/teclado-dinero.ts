/** Máximo de dígitos en pesos (RD$ 999,999,999.99). */
const MAX_ENTEROS = 9;

/** Texto que muestra el teclado para un valor en centavos: 125050 → "1250.5". */
export function centsATexto(cents: number): string {
  if (cents === 0) return '';
  const pesos = Math.trunc(cents / 100);
  const resto = cents % 100;
  if (resto === 0) return String(pesos);
  return `${pesos}.${String(resto).padStart(2, '0').replace(/0$/, '')}`;
}

/** Aplica una tecla (`0`–`9`, `.` o `borrar`) al texto; si no es válida, lo devuelve igual. */
export function aplicarTecla(texto: string, tecla: string): string {
  if (tecla === 'borrar') return texto.slice(0, -1);
  const [enteros = '', decimales] = texto.split('.');
  if (tecla === '.') {
    if (decimales !== undefined) return texto;
    return `${enteros || '0'}.`;
  }
  if (!/^\d$/.test(tecla)) return texto;
  if (decimales !== undefined) return decimales.length >= 2 ? texto : texto + tecla;
  if (enteros === '0') return tecla;
  if (enteros.length >= MAX_ENTEROS) return texto;
  return texto + tecla;
}
