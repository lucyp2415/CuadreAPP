/** Forma de todos los errores que devuelve la API (sección 5). `message` siempre en español. */
export interface ApiError {
  statusCode: number;
  message: string;
  code: string;
}
