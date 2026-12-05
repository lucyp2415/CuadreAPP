import type {
  CajaActual,
  CajaConResumen,
  ClienteDatos,
  ListaCajas,
  VentaDatos,
} from '@cuadre/shared';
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

/**
 * Criterio de listo de la Fase 5: la diferencia se calcula y se guarda, y nunca hay más de una
 * caja abierta por negocio.
 */
describe('Caja (e2e)', () => {
  let app: AppDePrueba;
  let dueno: Cuenta;
  let otro: Cuenta;
  let cajero: { accessToken: string };

  const http = () => request(app.getHttpServer());
  const como = (cuenta: { accessToken: string }) => `Bearer ${cuenta.accessToken}`;

  const abrir = (cuenta: { accessToken: string }, montoInicial: number) =>
    http().post('/api/caja/abrir').set('Authorization', como(cuenta)).send({ montoInicial });
  const cerrar = (cuenta: { accessToken: string }, efectivoContado: number) =>
    http().post('/api/caja/cerrar').set('Authorization', como(cuenta)).send({ efectivoContado });

  async function actual(cuenta: { accessToken: string }): Promise<CajaActual> {
    const res = await http().get('/api/caja/actual').set('Authorization', como(cuenta)).expect(200);
    return res.body as CajaActual;
  }

  async function vender(
    cuenta: { accessToken: string },
    precioUnit: number,
    metodoPago: string,
    extra: Record<string, unknown> = {},
  ): Promise<VentaDatos> {
    const res = await http()
      .post('/api/ventas')
      .set('Authorization', como(cuenta))
      .send({ items: [{ precioUnit }], metodoPago, ...extra })
      .expect(201);
    return res.body as VentaDatos;
  }

  const gastar = (cuenta: { accessToken: string }, monto: number, metodoPago = 'EFECTIVO') =>
    http()
      .post('/api/gastos')
      .set('Authorization', como(cuenta))
      .send({ monto, concepto: 'Hielo', metodoPago })
      .expect(201);

  beforeAll(async () => {
    app = await crearApp();
    dueno = await registrar(app, 'Colmado Caja');
    otro = await registrar(app, 'Colmado Vecino Caja');
    const email = correoUnico('cajero-caja');
    await http()
      .post('/api/usuarios')
      .set('Authorization', como(dueno))
      .send({ nombre: 'Cajero Caja', email, password: PASSWORD, rol: 'CAJERO' })
      .expect(201);
    cajero = (await http().post('/api/auth/login').send({ email, password: PASSWORD }).expect(200))
      .body as { accessToken: string };
  });

  afterAll(async () => {
    await app.close();
  });

  it('sin caja abierta: actual es null y no se puede cerrar', async () => {
    expect(await actual(dueno)).toEqual({ caja: null });
    const res = await cerrar(dueno, 0).expect(409);
    expect(res.body).toMatchObject({ code: 'CAJA_NO_ABIERTA' });
  });

  it('el cajero abre y cierra: esperado = inicial + ventas ef. + abonos ef. − gastos ef.', async () => {
    // Con la caja cerrada no se vende.
    const sinCaja = await http()
      .post('/api/ventas')
      .set('Authorization', como(dueno))
      .send({ items: [{ precioUnit: 99900 }], metodoPago: 'EFECTIVO' })
      .expect(409);
    expect(sinCaja.body).toMatchObject({ code: 'CAJA_CERRADA' });

    const abierta = (await abrir(cajero, 100000).expect(201)).body as CajaConResumen;
    expect(abierta).toMatchObject({
      estado: 'ABIERTA',
      montoInicial: 100000,
      abiertaPor: { nombre: 'Cajero Caja' },
      efectivoEsperado: null,
      resumen: { efectivoEsperado: 100000 },
    });

    await vender(cajero, 25000, 'EFECTIVO');
    await vender(cajero, 15000, 'EFECTIVO');
    await vender(cajero, 40000, 'TARJETA');
    const anulada = await vender(cajero, 7000, 'EFECTIVO');
    await http()
      .post(`/api/ventas/${anulada.id}/anular`)
      .set('Authorization', como(dueno))
      .send({ motivo: 'Error al cobrar' })
      .expect(200);

    const cliente = (
      await http()
        .post('/api/clientes')
        .set('Authorization', como(cajero))
        .send({ nombre: 'Doña Caja' })
        .expect(201)
    ).body as ClienteDatos;
    await vender(cajero, 20000, 'FIADO', { clienteId: cliente.id });
    await http()
      .post('/api/fiado/abonos')
      .set('Authorization', como(cajero))
      .send({ clienteId: cliente.id, monto: 5000, metodoPago: 'EFECTIVO' })
      .expect(201);
    await http()
      .post('/api/fiado/abonos')
      .set('Authorization', como(cajero))
      .send({ clienteId: cliente.id, monto: 3000, metodoPago: 'TRANSFERENCIA' })
      .expect(201);
    await gastar(cajero, 12500);
    await gastar(cajero, 50000, 'TARJETA');

    // 1000.00 + (250 + 150) + 50 − 125 = 1325.00
    const enVivo = await actual(dueno);
    expect(enVivo.caja?.resumen).toMatchObject({
      montoInicial: 100000,
      ventasEfectivo: 40000,
      abonosEfectivo: 5000,
      gastosEfectivo: 12500,
      efectivoEsperado: 132500,
      cantidadAbonos: 2,
      cantidadGastos: 2,
      ventas: [
        { metodo: 'EFECTIVO', cantidad: 2, total: 40000 },
        { metodo: 'TARJETA', cantidad: 1, total: 40000 },
        { metodo: 'FIADO', cantidad: 1, total: 20000 },
      ],
    });

    const cerrada = (await cerrar(cajero, 130000).expect(200)).body as CajaConResumen;
    expect(cerrada).toMatchObject({
      estado: 'CERRADA',
      efectivoEsperado: 132500,
      efectivoContado: 130000,
      diferencia: -2500,
      cerradaPor: { nombre: 'Cajero Caja' },
    });
    expect(await actual(dueno)).toEqual({ caja: null });

    // Lo que pasa después del cierre (aquí, un gasto) ya no entra en esa caja ni cambia lo guardado.
    await gastar(dueno, 10000);
    const historial = (
      await http().get('/api/caja/historial').set('Authorization', como(cajero)).expect(200)
    ).body as ListaCajas;
    expect(historial.cajas[0]).toMatchObject({
      id: cerrada.id,
      efectivoEsperado: 132500,
      efectivoContado: 130000,
      diferencia: -2500,
    });
  });

  it('una sola caja abierta, aunque dos personas abran a la vez', async () => {
    const respuestas = await Promise.all(
      Array.from({ length: 5 }, (_, i) => abrir(i % 2 ? cajero : dueno, 50000)),
    );
    const codigos = respuestas.map((r) => r.status).sort();
    expect(codigos).toEqual([201, 409, 409, 409, 409]);
    for (const r of respuestas.filter((x) => x.status === 409)) {
      expect(r.body).toMatchObject({ code: 'CAJA_YA_ABIERTA' });
    }

    // Cuadrada: contado igual al esperado.
    const cerrada = (await cerrar(dueno, 50000).expect(200)).body as CajaConResumen;
    expect(cerrada.diferencia).toBe(0);
    await cerrar(dueno, 50000).expect(409);
  });

  it('un movimiento registrado mientras se cierra queda dentro o fuera, nunca a medias', async () => {
    await abrir(dueno, 0).expect(201);
    const [cierre] = await Promise.all([
      cerrar(dueno, 0),
      ...Array.from({ length: 5 }, () => gastar(cajero, 1000)),
    ]);
    const caja = cierre.body as CajaConResumen;
    // Lo guardado es igual a lo que de verdad quedó ligado a la caja.
    const recalculado = (
      await http().get('/api/caja/historial?limite=1').set('Authorization', como(dueno)).expect(200)
    ).body as ListaCajas;
    expect(recalculado.cajas[0]?.id).toBe(caja.id);
    expect((caja.efectivoEsperado ?? 0) + caja.resumen.gastosEfectivo).toBe(0);
    // En la BD, los gastos ligados a la caja son exactamente los que contó el cierre.
    const ligados = await app.get(PrismaService).gasto.count({ where: { sesionCajaId: caja.id } });
    expect(ligados).toBe(caja.resumen.cantidadGastos);
    expect(caja.resumen.cantidadGastos * 1000).toBe(caja.resumen.gastosEfectivo);
  });

  it('cada negocio tiene su caja: el otro no ve ni cierra la ajena', async () => {
    await abrir(dueno, 10000).expect(201);
    expect(await actual(otro)).toEqual({ caja: null });
    await cerrar(otro, 0).expect(409);
    const ajeno = (
      await http().get('/api/caja/historial').set('Authorization', como(otro)).expect(200)
    ).body as ListaCajas;
    expect(ajeno.cajas).toEqual([]);
    // El otro negocio abre la suya sin chocar con la del primero.
    await abrir(otro, 0).expect(201);
    await cerrar(dueno, 10000).expect(200);
    await cerrar(otro, 0).expect(200);
  });

  it('valida los montos y pagina el historial', async () => {
    const res = await abrir(dueno, -1).expect(400);
    expect(res.body).toMatchObject({ message: 'El monto no puede ser negativo.' });
    const pagina = (
      await http().get('/api/caja/historial?limite=2').set('Authorization', como(dueno)).expect(200)
    ).body as ListaCajas;
    expect(pagina.cajas).toHaveLength(2);
    expect(pagina.siguiente).not.toBeNull();
    const resto = (
      await http()
        .get(`/api/caja/historial?limite=2&antesDe=${encodeURIComponent(pagina.siguiente ?? '')}`)
        .set('Authorization', como(dueno))
        .expect(200)
    ).body as ListaCajas;
    expect(resto.cajas.length).toBeGreaterThan(0);
    expect(resto.cajas.some((c) => pagina.cajas.some((p) => p.id === c.id))).toBe(false);
  });
});
