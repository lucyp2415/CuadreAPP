import { z } from 'zod';
import { Rol } from '../enums';
import { PASSWORD_MAX, PASSWORD_MIN } from './auth';
import { emailSchema, textoRequerido } from './comunes';

const rolSchema = z.enum([Rol.DUENO, Rol.CAJERO], { error: 'Elige si es dueño o vendedor/a.' });

const passwordNuevaSchema = z
  .string({ error: 'Escribe una contraseña.' })
  .min(PASSWORD_MIN, `Usa al menos ${String(PASSWORD_MIN)} caracteres.`)
  .max(PASSWORD_MAX, `Usa como máximo ${String(PASSWORD_MAX)} caracteres.`);

/** `POST /usuarios` (solo el dueño): agrega un usuario a su negocio. */
export const crearUsuarioSchema = z.strictObject(
  {
    nombre: textoRequerido('Escribe el nombre.', 80),
    email: emailSchema,
    password: passwordNuevaSchema,
    rol: rolSchema,
  },
  { error: 'Hay un campo que no se puede usar aquí.' },
);
export type CrearUsuarioInput = z.input<typeof crearUsuarioSchema>;
export type CrearUsuario = z.output<typeof crearUsuarioSchema>;

/**
 * `PATCH /usuarios/:id` (solo el dueño). Solo cambia lo que se envía. `password` pone una
 * contraseña nueva (por si se le olvidó) y cierra las sesiones abiertas de ese usuario.
 */
export const actualizarUsuarioSchema = z.strictObject(
  {
    nombre: textoRequerido('Escribe el nombre.', 80).optional(),
    email: emailSchema.optional(),
    rol: rolSchema.optional(),
    activo: z.boolean({ error: 'Indica sí o no.' }).optional(),
    password: passwordNuevaSchema.optional(),
  },
  { error: 'Hay un campo que no se puede cambiar aquí.' },
);
export type ActualizarUsuarioInput = z.input<typeof actualizarUsuarioSchema>;
export type ActualizarUsuario = z.output<typeof actualizarUsuarioSchema>;

/** Usuario del negocio tal como lo ve el dueño (nunca incluye el hash). */
export interface UsuarioNegocio {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
  activo: boolean;
}
