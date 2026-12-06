import { diaEnRD, type GastoDatos, type ListaGastos } from '@cuadre/shared';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  type AppDePrueba,
  type Cuenta,
  correoUnico,
  crearApp,
  PASSWORD,
  registrar,
} from './helpers';

describe('Gastos (e2e)', () => {
  let app: AppDePrueba;
  let prisma: PrismaService;
  let dueno: Cuenta;
  let cajero: { accessToken: string };

  const http = () => request(app.getHttpServer());
  const como = (cuenta: { accessToken: string }) => `Bearer ${cuenta.accessToken}`;
  const hoy = diaEnRD();

  const gastar = (cuenta: { accessToken: string }, datos: Record<string, unknown>) =>
    http()
      .post('/api/gastos')
      .set('Authorization', como(cuenta))
      .send({ metodoPago: 'EFECTIVO', concepto: 'Hielo', monto: 15000, ...datos });

  beforeAll(async () => {
    app = await crearApp();
    prisma = app.get(PrismaService);
    dueno = await registrar(app, 'Colmado Gastos');
    const email = correoUnico('cajero-gastos');
    await http()
      .post('/api/usuarios')
      .set('Authorization', como(dueno))
      .send({ nombre: 'Cajero Gastos', email, password: PASSWORD, rol: 'CAJERO' })
      .expect(201);
    cajero = (await http().post('/api/auth/login').send({ email, password: PASSWORD }).expect(200))
      .body as { accessToken: string };
  });

  afterAll(async () => {
    await app.close();
  });

  it('el cajero no ve, no registra ni toca gastos', async () => {
    const gasto = (await gastar(dueno, { concepto: 'Gasolina', monto: 50000 }).expect(201))
      .body as GastoDatos;
    await gastar(cajero, { concepto: 'Hielo', monto: 100 }).expect(403);
    await http()
      .get(`/api/gastos?desde=${hoy}&hasta=${hoy}`)
      .set('Authorization', como(cajero))
      .expect(403);
    await http().get(`/api/gastos/${gasto.id}`).set('Authorization', como(cajero)).expect(403);
    await http()
      .patch(`/api/gastos/${gasto.id}`)
      .set('Authorization', como(cajero))
      .send({ monto: 1 })
      .expect(403);
    await http().delete(`/api/gastos/${gasto.id}`).set('Authorization', como(cajero)).expect(403);
    await http().delete(`/api/gastos/${gasto.id}`).set('Authorization', como(dueno)).expect(204);
  });

  it('el dueño registra gastos y se listan con su resumen', async () => {
    const gasto = (
      await gastar(dueno, {
        concepto: 'Funda de hielo',
        categoria: 'Mercancía',
        monto: 12500,
      }).expect(201)
    ).body as GastoDatos;
    expect(gasto).toMatchObject({
      concepto: 'Funda de hielo',
      categoria: 'Mercancía',
      monto: 12500,
      usuario: { nombre: expect.any(String) as string },
    });
    await gastar(dueno, { concepto: 'Luz', monto: 300000, metodoPago: 'TRANSFERENCIA' }).expect(
      201,
    );

    const lista = (
      await http()
        .get(`/api/gastos?desde=${hoy}&hasta=${hoy}`)
        .set('Authorization', como(dueno))
        .expect(200)
    ).body as ListaGastos;
    expect(lista.gastos.map((g) => g.concepto)).toEqual(['Luz', 'Funda de hielo']);
    expect(lista.resumen).toEqual({ cantidad: 2, total: 312500 });

    const efectivo = (
      await http()
        .get(`/api/gastos?desde=${hoy}&hasta=${hoy}&metodo=EFECTIVO`)
        .set('Authorization', como(dueno))
        .expect(200)
    ).body as ListaGastos;
    expect(efectivo.resumen.total).toBe(12500);
  });

  it('no acepta fiado ni montos en cero', async () => {
    await gastar(dueno, { metodoPago: 'FIADO' }).expect(400);
    await gastar(dueno, { monto: 0 }).expect(400);
  });

  it('el dueño corrige o borra, y queda en la auditoría', async () => {
    const gasto = (await gastar(dueno, { concepto: 'Gasolina', monto: 50000 }).expect(201))
      .body as GastoDatos;

    const editado = await http()
      .patch(`/api/gastos/${gasto.id}`)
      .set('Authorization', como(dueno))
      .send({ monto: 45000, categoria: 'Transporte' })
      .expect(200);
    expect(editado.body).toMatchObject({
      monto: 45000,
      categoria: 'Transporte',
      concepto: 'Gasolina',
    });

    await http().delete(`/api/gastos/${gasto.id}`).set('Authorization', como(dueno)).expect(204);
    await http().get(`/api/gastos/${gasto.id}`).set('Authorization', como(dueno)).expect(404);

    const auditoria = await prisma.auditoria.findMany({
      where: { entidadId: gasto.id },
      orderBy: { creadoEn: 'asc' },
    });
    expect(auditoria.map((a) => a.accion)).toEqual(['EDITAR_GASTO', 'ELIMINAR_GASTO']);
    expect(auditoria[0]?.datos).toMatchObject({ antes: { monto: 50000 } });
  });

  it('no se ve ni se toca un gasto de otro negocio', async () => {
    const otro = await registrar(app, 'Ferretería Ajena');
    const ajeno = (await gastar(otro, { concepto: 'Ajeno' }).expect(201)).body as GastoDatos;

    await http().get(`/api/gastos/${ajeno.id}`).set('Authorization', como(dueno)).expect(404);
    await http()
      .patch(`/api/gastos/${ajeno.id}`)
      .set('Authorization', como(dueno))
      .send({ monto: 1 })
      .expect(404);
    await http().delete(`/api/gastos/${ajeno.id}`).set('Authorization', como(dueno)).expect(404);
    const lista = (
      await http()
        .get(`/api/gastos?desde=${hoy}&hasta=${hoy}`)
        .set('Authorization', como(dueno))
        .expect(200)
    ).body as ListaGastos;
    expect(lista.gastos.some((g) => g.id === ajeno.id)).toBe(false);
  });
});
