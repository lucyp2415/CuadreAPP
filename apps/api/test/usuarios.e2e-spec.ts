import type { UsuarioNegocio } from '@cuadre/shared';
import request from 'supertest';
import {
  type AppDePrueba,
  type Cuenta,
  conCookie,
  cookieRefresh,
  correoUnico,
  crearApp,
  PASSWORD,
  registrar,
} from './helpers';

describe('Usuarios (e2e)', () => {
  let app: AppDePrueba;
  let dueno: Cuenta;
  let otroNegocio: Cuenta;

  const http = () => request(app.getHttpServer());
  const como = (cuenta: { accessToken: string }) => `Bearer ${cuenta.accessToken}`;

  async function crearCajero(email = correoUnico('cajero')): Promise<UsuarioNegocio> {
    const res = await http()
      .post('/api/usuarios')
      .set('Authorization', como(dueno))
      .send({ nombre: 'Juan Cajero', email, password: PASSWORD, rol: 'CAJERO' })
      .expect(201);
    return res.body as UsuarioNegocio;
  }

  beforeAll(async () => {
    app = await crearApp();
    dueno = await registrar(app, 'Colmado Usuarios');
    otroNegocio = await registrar(app, 'Salón Ajeno');
  });

  afterAll(async () => {
    await app.close();
  });

  it('el dueño agrega un cajero, que puede entrar con su correo', async () => {
    const email = correoUnico('cajero');
    const cajero = await crearCajero(email);
    expect(cajero).toEqual({
      id: expect.any(String) as unknown,
      nombre: 'Juan Cajero',
      email,
      rol: 'CAJERO',
      activo: true,
    });

    const login = await http()
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    expect(login.body).toMatchObject({
      usuario: { rol: 'CAJERO' },
      negocio: { id: dueno.sesion.negocio.id },
    });
  });

  it('lista solo los usuarios del propio negocio y nunca el hash', async () => {
    await crearCajero();
    const res = await http().get('/api/usuarios').set('Authorization', como(dueno)).expect(200);
    const usuarios = res.body as (UsuarioNegocio & { passwordHash?: string })[];

    expect(usuarios.map((u) => u.email)).toContain(dueno.email);
    expect(usuarios.map((u) => u.email)).not.toContain(otroNegocio.email);
    expect(usuarios.every((u) => u.passwordHash === undefined)).toBe(true);
  });

  it('no deja repetir un correo, aunque sea de otro negocio', async () => {
    const res = await http()
      .post('/api/usuarios')
      .set('Authorization', como(dueno))
      .send({ nombre: 'Copia', email: otroNegocio.email, password: PASSWORD, rol: 'CAJERO' })
      .expect(409);
    expect(res.body).toMatchObject({ code: 'EMAIL_EN_USO' });
  });

  it('desactivar a un cajero le cierra la sesión y ya no puede entrar', async () => {
    const email = correoUnico('cajero');
    const cajero = await crearCajero(email);
    const login = await http()
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    const refresh = cookieRefresh(login) ?? '';

    await http()
      .patch(`/api/usuarios/${cajero.id}`)
      .set('Authorization', como(dueno))
      .send({ activo: false })
      .expect(200);

    await http().post('/api/auth/refresh').set('Cookie', conCookie(refresh)).expect(401);
    const res = await http()
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(403);
    expect(res.body).toMatchObject({ code: 'USUARIO_INACTIVO' });
  });

  it('cambiar la contraseña deja entrar con la nueva', async () => {
    const email = correoUnico('cajero');
    const cajero = await crearCajero(email);
    await http()
      .patch(`/api/usuarios/${cajero.id}`)
      .set('Authorization', como(dueno))
      .send({ password: 'otra-clave-nueva' })
      .expect(200);

    await http().post('/api/auth/login').send({ email, password: PASSWORD }).expect(401);
    await http().post('/api/auth/login').send({ email, password: 'otra-clave-nueva' }).expect(200);
  });

  it('el dueño no puede desactivarse ni quitarse el rol', async () => {
    const yo = dueno.sesion.usuario.id;
    for (const cambio of [{ activo: false }, { rol: 'CAJERO' }]) {
      const res = await http()
        .patch(`/api/usuarios/${yo}`)
        .set('Authorization', como(dueno))
        .send(cambio)
        .expect(409);
      expect(res.body).toMatchObject({ code: 'NO_PUEDES_CAMBIARTE' });
    }
    // Su nombre sí lo puede cambiar.
    await http()
      .patch(`/api/usuarios/${yo}`)
      .set('Authorization', como(dueno))
      .send({ nombre: 'Dueño Renombrado' })
      .expect(200);
  });

  it('no puede tocar usuarios de otro negocio', async () => {
    const ajeno = otroNegocio.sesion.usuario.id;
    const res = await http()
      .patch(`/api/usuarios/${ajeno}`)
      .set('Authorization', como(dueno))
      .send({ activo: false })
      .expect(404);
    expect(res.body).toMatchObject({ code: 'USUARIO_NO_ENCONTRADO' });

    await http().get('/api/auth/me').set('Authorization', como(otroNegocio)).expect(200);
  });

  it('el cajero no puede ver ni crear usuarios', async () => {
    const email = correoUnico('cajero');
    await crearCajero(email);
    const login = await http()
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    const cajero = login.body as { accessToken: string };

    await http().get('/api/usuarios').set('Authorization', como(cajero)).expect(403);
    await http()
      .post('/api/usuarios')
      .set('Authorization', como(cajero))
      .send({ nombre: 'X', email: correoUnico(), password: PASSWORD, rol: 'DUENO' })
      .expect(403);
  });
});
