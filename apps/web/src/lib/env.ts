/**
 * URL base de la API (incluye `/api`). Se puede fijar en build con VITE_API_URL. Si no, en
 * desarrollo es la API local y en producción `/api` del mismo dominio (`server.mjs` la pasa a la
 * API por la red privada de Railway).
 */
const definida = import.meta.env.VITE_API_URL?.trim();
// Vacía cuenta como no definida (en Railway es fácil dejarla en blanco).
export const API_URL: string = definida
  ? definida.replace(/\/+$/, '')
  : import.meta.env.DEV
    ? 'http://localhost:3000/api'
    : '/api';
