import { z } from 'zod';
import type { Rol } from '../enums';
import { emailSchema, textoRequerido } from './comunes';
import type { NegocioDatos } from './negocio';

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/** `POST /auth/registro`: crea el negocio y su dueño. */
export const registroSchema = z.object({
  nombreNegocio: textoRequerido('Escribe el nombre de tu negocio.', 80),
  nombre: textoRequerido('Escribe tu nombre.', 80),
  email: emailSchema,
  password: z
    .string({ error: 'Escribe una contraseña.' })
    .min(PASSWORD_MIN, `Usa al menos ${String(PASSWORD_MIN)} caracteres.`)
    .max(PASSWORD_MAX, `Usa como máximo ${String(PASSWORD_MAX)} caracteres.`),
});
export type RegistroInput = z.input<typeof registroSchema>;
export type Registro = z.output<typeof registroSchema>;

/** `POST /auth/login`. */
export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ error: 'Escribe tu contraseña.' })
    .min(1, 'Escribe tu contraseña.')
    .max(PASSWORD_MAX, 'Esa contraseña es demasiado larga.'),
});
export type LoginInput = z.input<typeof loginSchema>;
export type Login = z.output<typeof loginSchema>;

/** Usuario autenticado tal como lo ve el frontend (nunca incluye el hash). */
export interface UsuarioSesion {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
}

/** `GET /auth/me`. */
export interface Yo {
  usuario: UsuarioSesion;
  negocio: NegocioDatos;
}

/** Respuesta de registro, login y refresh. El refresh token va aparte, en una cookie httpOnly. */
export interface SesionRespuesta extends Yo {
  accessToken: string;
}
