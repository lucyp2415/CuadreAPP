import { JwtService } from '@nestjs/jwt';
import type { NegocioDatos } from '@cuadre/shared';
import request from 'supertest';
import { hashPassword } from '../src/modules/auth/password';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  type AppDePrueba,
  type Cuenta,
  correoUnico,
  crearApp,
  PASSWORD,
  registrar,
} from './helpers';

/**
 * Criterio de listo de la Fase 1: un usuario nunca ve ni cambia datos de otro negocio.
 * El negocio sale siempre del token (`@NegocioActual()`), nunca de la URL ni del cuerpo.
 */
describe('Aislamiento entre negocios (e2e)', () => {
  let app: AppDePrueba;
  let prisma: PrismaService;
  let colmado: Cuenta;
  let salon: Cuenta;

  const http = () => request(app.getHttpServer());
  const como = (cuenta: { accessToken: string }) => `Bearer ${cuenta.accessToken}`;

  beforeAll(async () => {
    app = await crearApp();
    prisma = app.get(PrismaService);
    colmado = await registrar(app, 'Colmado La Esquina');
    salon = await registrar(app, 'Salón Divina');
  });

  afterAll(async () => {
    await app.close();
  });

  it('cada dueño ve solo su negocio', async () => {
    const a = await http().get('/api/negocio').set('Authorization', como(colmado)).expect(200);
    const b = await http().get('/api/negocio').set('Authorization', como(salon)).expect(200);

    expect((a.body as NegocioDatos).nombre).toBe('Colmado La Esquina');
    expect((b.body as NegocioDatos).nombre).toBe('Salón Divina');
    expect((a.body as NegocioDatos).id).not.toBe((b.body as NegocioDatos).id);
  });

  it('cambiar los ajustes de un negocio no toca al otro', async () => {
    const res = await http()
      .patch('/api/negocio')
      .set('Authorization', como(colmado))
      .send({ telefono: '809-555-0001', preciosIncluyenItbis: false })
      .expect(200);
    expect(res.body).toMatchObject({ telefono: '809-555-0001', preciosIncluyenItbis: false });

    const otro = await prisma.negocio.findUniqueOrThrow({ where: { id: salon.sesion.negocio.id } });
    expect(otro).toMatchObject({
      nombre: 'Salón Divina',
      telefono: null,
      preciosIncluyenItbis: true,
    });
  });

  it('no se puede apuntar a otro negocio mandando su id en el cuerpo', async () => {
    const res = await http()
      .patch('/api/negocio')
      .set('Authorization', como(colmado))
      .send({ id: salon.sesion.negocio.id, nombre: 'Hackeado' })
      .expect(400);
    expect(res.body).toMatchObject({ code: 'DATOS_INVALIDOS' });

    const otro = await prisma.negocio.findUniqueOrThrow({ where: { id: salon.sesion.negocio.id } });
    expect(otro.nombre).toBe('Salón Divina');
  });

  it('un token con el negocio de otro pero firmado sin el secreto no sirve', async () => {
    const falso = await new JwtService({
      secret: 'no-es-el-secreto-de-cuadre-0123456789',
    }).signAsync({
      sub: colmado.sesion.usuario.id,
      negocioId: salon.sesion.negocio.id,
      rol: 'DUENO',
    });
    await http().get('/api/negocio').set('Authorization', `Bearer ${falso}`).expect(401);
  });

  it('/auth/me no mezcla usuario de un negocio con el negocio de otro', async () => {
    // Token válido pero con un negocioId ajeno (p. ej. si el usuario cambiara de negocio).
    const mezclado = await new JwtService({ secret: process.env.JWT_SECRET }).signAsync({
      sub: colmado.sesion.usuario.id,
      negocioId: salon.sesion.negocio.id,
      rol: 'DUENO',
    });
    await http().get('/api/auth/me').set('Authorization', `Bearer ${mezclado}`).expect(401);
  });

  it('sin sesión no hay datos de ningún negocio', async () => {
    await http().get('/api/negocio').expect(401);
    await http().patch('/api/negocio').send({ nombre: 'X' }).expect(401);
  });

  describe('cajero', () => {
    let cajero: { accessToken: string };

    beforeAll(async () => {
      // La gestión de usuarios llega en otra fase: el cajero se crea directo en la BD.
      const email = correoUnico('cajero');
      await prisma.usuario.create({
        data: {
          negocioId: colmado.sesion.negocio.id,
          nombre: 'Cajero',
          email,
          passwordHash: await hashPassword(PASSWORD),
          rol: 'CAJERO',
        },
      });
      const res = await http()
        .post('/api/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200);
      cajero = res.body as { accessToken: string };
    });

    it('ve los datos de su propio negocio', async () => {
      const res = await http().get('/api/negocio').set('Authorization', como(cajero)).expect(200);
      expect((res.body as NegocioDatos).id).toBe(colmado.sesion.negocio.id);
    });

    it('no puede cambiar los ajustes del negocio', async () => {
      const res = await http()
        .patch('/api/negocio')
        .set('Authorization', como(cajero))
        .send({ preciosIncluyenItbis: true })
        .expect(403);
      expect(res.body).toEqual({
        statusCode: 403,
        code: 'SIN_PERMISO',
        message: 'Solo el dueño del negocio puede hacer esto.',
      });
    });
  });
});
