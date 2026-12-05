/** El error de Prisma es por un índice único (p. ej. dos registros simultáneos con el mismo correo). */
export function esViolacionUnica(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
