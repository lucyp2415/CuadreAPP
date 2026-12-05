import { HttpStatus, Injectable } from '@nestjs/common';
import type { ActualizarUsuario, CrearUsuario, UsuarioNegocio } from '@cuadre/shared';
import type { UsuarioToken } from '../../common/auth/usuario-token';
import { AppException } from '../../common/errors/app.exception';
import { esViolacionUnica } from '../../common/errors/prisma-errores';
import { PrismaService } from '../../prisma/prisma.service';
import { hashPassword } from '../auth/password';

export const USUARIO_NEGOCIO_SELECT = {
  id: true,
  nombre: true,
  email: true,
  rol: true,
  activo: true,
} as const;

export const emailEnUso = () =>
  new AppException(
    HttpStatus.CONFLICT,
    'EMAIL_EN_USO',
    'Ya hay una cuenta con ese correo. Usa otro correo.',
  );

/** Usuarios del negocio. Solo el dueño llega aquí (`@Roles('DUENO')` en el controlador). */
@Injectable()
export class UsuariosService {
  constructor(private readonly prisma: PrismaService) {}

  listar(negocioId: string): Promise<UsuarioNegocio[]> {
    return this.prisma.usuario.findMany({
      where: { negocioId },
      select: USUARIO_NEGOCIO_SELECT,
      orderBy: [{ activo: 'desc' }, { rol: 'asc' }, { nombre: 'asc' }],
    });
  }

  async crear(negocioId: string, datos: CrearUsuario): Promise<UsuarioNegocio> {
    await this.exigirCorreoLibre(datos.email);
    const { password, ...resto } = datos;
    try {
      return await this.prisma.usuario.create({
        data: { ...resto, negocioId, passwordHash: await hashPassword(password) },
        select: USUARIO_NEGOCIO_SELECT,
      });
    } catch (error) {
      if (esViolacionUnica(error)) throw emailEnUso();
      throw error;
    }
  }

  /**
   * Cambia un usuario del negocio. Desactivarlo o cambiarle la contraseña cierra sus sesiones
   * (sus refresh tokens dejan de servir; el access token vence en 15 min como máximo).
   */
  async actualizar(
    actual: UsuarioToken,
    id: string,
    datos: ActualizarUsuario,
  ): Promise<UsuarioNegocio> {
    const usuario = await this.prisma.usuario.findFirst({
      where: { id, negocioId: actual.negocioId },
      select: USUARIO_NEGOCIO_SELECT,
    });
    if (!usuario) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'USUARIO_NO_ENCONTRADO',
        'No encontramos ese usuario en tu negocio.',
      );
    }

    // Así siempre queda al menos un dueño activo: quien hace el cambio.
    const esUnoMismo = id === actual.usuarioId;
    if (esUnoMismo && (datos.activo === false || (datos.rol && datos.rol !== 'DUENO'))) {
      throw new AppException(
        HttpStatus.CONFLICT,
        'NO_PUEDES_CAMBIARTE',
        'No puedes desactivarte ni quitarte el rol de dueño a ti mismo.',
      );
    }
    if (datos.email && datos.email !== usuario.email) await this.exigirCorreoLibre(datos.email);

    const { password, ...resto } = datos;
    const passwordHash = password ? await hashPassword(password) : undefined;
    const cerrarSesiones = datos.activo === false || passwordHash !== undefined;

    try {
      const [actualizado] = await this.prisma.$transaction([
        this.prisma.usuario.update({
          where: { id, negocioId: actual.negocioId },
          data: { ...resto, passwordHash },
          select: USUARIO_NEGOCIO_SELECT,
        }),
        ...(cerrarSesiones
          ? [
              this.prisma.refreshToken.updateMany({
                where: { usuarioId: id, revocado: false },
                data: { revocado: true },
              }),
            ]
          : []),
      ]);
      return actualizado;
    } catch (error) {
      if (esViolacionUnica(error)) throw emailEnUso();
      throw error;
    }
  }

  private async exigirCorreoLibre(email: string): Promise<void> {
    const existe = await this.prisma.usuario.count({ where: { email } });
    if (existe > 0) throw emailEnUso();
  }
}
