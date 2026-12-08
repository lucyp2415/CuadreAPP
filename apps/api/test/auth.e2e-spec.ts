import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  type AppDePrueba,
  conCookie,
  cookieRefresh,
  correoUnico,
  crearApp,
  PASSWORD,
  registrar,
} from './helpers';

describe('Auth (e2e)', () => {
  let app: AppDePrueba;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await crearApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('POST /api/auth/registro', () => {
    it('crea el negocio con su dueño, abre sesión y pone el refresh en una cookie httpOnly', async () => {
      const email = correoUnico();
      const res = await http()
        .post('/api/auth/registro')
        .send({
          nombreNegocio: '  Colmado Don Pedro ',
          nombre: 'Pedro',
          email: email.toUpperCase(),
          password: PASSWORD,
        })
        .expect(201);

      expect(res.body).toMatchObject({
        accessToken: expect.any(String) as unknown,
        usuario: { nombre: 'Pedro', email, rol: 'DUENO' },
        negocio: {
          nombre: 'Colmado Don Pedro',
          preciosIncluyenItbis: true,
          permitirVentaSinStock: true,
          diasCambio: 5,
          usaFiado: true,
        },
      });
      expect(JSON.stringify(res.body)).not.toContain('password');

      const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).join(';');
      expect(cookie).toMatch(/cuadre_refresh=[^;]+/);
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('Path=/api/auth');
      expect(cookie).toContain('SameSite=Lax');

      const usuario = await prisma.usuario.findUniqueOrThrow({ where: { email } });
      expect(usuario.passwordHash).toMatch(/^scrypt\$/);
      expect(usuario.passwordHash).not.toContain(PASSWORD);
    });

    it('no deja registrar dos veces el mismo correo (sin importar mayúsculas)', async () => {
      const { email } = await registrar(app, 'Primero');
      const res = await http()
        .post('/api/auth/registro')
        .send({
          nombreNegocio: 'Segundo',
          nombre: 'Otra',
          email: email.toUpperCase(),
          password: PASSWORD,
        })
        .expect(409);

      expect(res.body).toMatchObject({ code: 'EMAIL_EN_USO' });
    });

    it('valida los datos con mensajes en español', async () => {
      const res = await http()
        .post('/api/auth/registro')
        .send({ nombreNegocio: 'X', nombre: 'Y', email: correoUnico(), password: '123' })
        .expect(400);

      expect(res.body).toEqual({
        statusCode: 400,
        code: 'DATOS_INVALIDOS',
        message: 'Usa al menos 8 caracteres.',
      });
    });
  });

  describe('POST /api/auth/login', () => {
    it('entra con correo y contraseña', async () => {
      const { email } = await registrar(app, 'Salón Bella');
      const res = await http()
        .post('/api/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200);

      expect(res.body).toMatchObject({ usuario: { email }, negocio: { nombre: 'Salón Bella' } });
      expect(cookieRefresh(res)).toBeDefined();
    });

    it('responde igual si la contraseña está mal o si el correo no existe', async () => {
      const { email } = await registrar(app, 'Ferretería');
      const mala = await http()
        .post('/api/auth/login')
        .send({ email, password: 'otra-clave-123' })
        .expect(401);
      const noExiste = await http()
        .post('/api/auth/login')
        .send({ email: correoUnico(), password: PASSWORD })
        .expect(401);

      expect(mala.body).toEqual(noExiste.body);
      expect(mala.body).toMatchObject({ code: 'CREDENCIALES_INVALIDAS' });
    });

    it('no deja entrar a un usuario desactivado', async () => {
      const { email } = await registrar(app, 'Fritura');
      await prisma.usuario.update({ where: { email }, data: { activo: false } });

      const res = await http()
        .post('/api/auth/login')
        .send({ email, password: PASSWORD })
        .expect(403);
      expect(res.body).toMatchObject({ code: 'USUARIO_INACTIVO' });
    });

    it('tras 5 fallos con un correo responde 429 con Retry-After, aunque la clave sea buena', async () => {
      const { email } = await registrar(app, 'Colmado Bloqueado');
      for (let i = 0; i < 5; i++) {
        await http()
          .post('/api/auth/login')
          .send({ email, password: 'no-es-la-clave' })
          .expect(401);
      }

      const res = await http()
        .post('/api/auth/login')
        .send({ email, password: PASSWORD })
        .expect(429);
      expect(res.body).toMatchObject({ statusCode: 429, code: 'DEMASIADOS_INTENTOS' });
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    });
  });

  describe('GET /api/auth/me y rutas protegidas', () => {
    it('exige sesión', async () => {
      const res = await http().get('/api/auth/me').expect(401);
      expect(res.body).toMatchObject({ code: 'NO_AUTENTICADO' });
    });

    it('rechaza un token firmado con otro secreto', async () => {
      const falso = await new JwtService({
        secret: 'otro-secreto-que-no-es-el-de-cuadre-1234',
      }).signAsync({
        sub: 'x',
        negocioId: 'y',
        rol: 'DUENO',
      });
      await http().get('/api/auth/me').set('Authorization', `Bearer ${falso}`).expect(401);
    });

    it('distingue un access token vencido', async () => {
      const vencido = await new JwtService({ secret: process.env.JWT_SECRET }).signAsync({
        sub: 'x',
        negocioId: 'y',
        rol: 'DUENO',
        exp: Math.floor(Date.now() / 1000) - 60,
      });
      const res = await http()
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${vencido}`)
        .expect(401);
      expect(res.body).toMatchObject({ code: 'SESION_VENCIDA' });
    });

    it('devuelve el usuario y el negocio de la sesión', async () => {
      const cuenta = await registrar(app, 'Tienda Mía');
      const res = await http()
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${cuenta.accessToken}`)
        .expect(200);

      expect(res.body).toEqual({ usuario: cuenta.sesion.usuario, negocio: cuenta.sesion.negocio });
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('rota el refresh token: entrega uno nuevo y el viejo deja de servir', async () => {
      const cuenta = await registrar(app, 'Colmado Rotativo');

      const res = await http()
        .post('/api/auth/refresh')
        .set('Cookie', conCookie(cuenta.refresh))
        .expect(200);
      const nuevo = cookieRefresh(res);
      expect(res.body).toMatchObject({
        accessToken: expect.any(String) as unknown,
        usuario: { email: cuenta.email },
      });
      expect(nuevo).toBeDefined();
      expect(nuevo).not.toBe(cuenta.refresh);

      await http()
        .post('/api/auth/refresh')
        .set('Cookie', conCookie(nuevo ?? ''))
        .expect(200);
    });

    it('si alguien reusa un refresh ya usado, cierra todas las sesiones del usuario', async () => {
      const cuenta = await registrar(app, 'Colmado Robado');
      const res = await http()
        .post('/api/auth/refresh')
        .set('Cookie', conCookie(cuenta.refresh))
        .expect(200);
      const legitimo = cookieRefresh(res) ?? '';

      const reuso = await http()
        .post('/api/auth/refresh')
        .set('Cookie', conCookie(cuenta.refresh))
        .expect(401);
      expect(reuso.body).toMatchObject({ code: 'SESION_VENCIDA' });

      // El token que sí era válido también queda revocado.
      await http().post('/api/auth/refresh').set('Cookie', conCookie(legitimo)).expect(401);
    });

    it('sin cookie responde 401 y borra la cookie', async () => {
      const res = await http().post('/api/auth/refresh').expect(401);
      expect(res.body).toMatchObject({ code: 'SESION_VENCIDA' });
      expect(([] as string[]).concat(res.headers['set-cookie'] ?? []).join(';')).toMatch(
        /cuadre_refresh=;/,
      );
    });

    it('rechaza solicitudes desde otra web (CSRF)', async () => {
      const cuenta = await registrar(app, 'Colmado CSRF');
      const res = await http()
        .post('/api/auth/refresh')
        .set('Origin', 'https://sitio-malo.example')
        .set('Cookie', conCookie(cuenta.refresh))
        .expect(403);
      expect(res.body).toMatchObject({ code: 'ORIGEN_NO_PERMITIDO' });

      await http()
        .post('/api/auth/refresh')
        .set('Origin', 'http://localhost:5173')
        .set('Cookie', conCookie(cuenta.refresh))
        .expect(200);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('revoca el refresh token y borra la cookie', async () => {
      const cuenta = await registrar(app, 'Colmado Salida');
      await http().post('/api/auth/logout').set('Cookie', conCookie(cuenta.refresh)).expect(204);
      await http().post('/api/auth/refresh').set('Cookie', conCookie(cuenta.refresh)).expect(401);
    });

    it('no falla si no hay sesión', async () => {
      await http().post('/api/auth/logout').expect(204);
    });
  });
});
