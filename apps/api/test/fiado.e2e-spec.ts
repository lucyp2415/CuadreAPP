import type {
  AbonoRespuesta,
  CajaActual,
  ClienteDatos,
  EstadoCuenta,
  ListaDeudores,
  VentaDatos,
} from '@cuadre/shared';
import request from 'supertest';
import {
  type AppDePrueba,
  type Cuenta,
  correoUnico,
  crearApp,
  PASSWORD,
  registrar,
} from './helpers';

/**
 * Criterio de listo de la Fase 4 (fiado): el saldo del cliente siempre cuadra con
 * fiados − abonos, también con anulaciones y abonos simultáneos.
 */
describe('Clientes y fiado (e2e)', () => {
  let app: AppDePrueba;
  let dueno: Cuenta;
  let otro: Cuenta;
  let cajero: { accessToken: string };

  const http = () => request(app.getHttpServer());
  const como = (cuenta: { accessToken: string }) => `Bearer ${cuenta.accessToken}`;

  async function crearCliente(
    cuenta: { accessToken: string },
    datos: Record<string, unknown> = {},
  ): Promise<ClienteDatos> {
    const res = await http()
      .post('/api/clientes')
      .set('Authorization', como(cuenta))
      .send({ nombre: 'Rosa Peña', ...datos })
      .expect(201);
    return res.body as ClienteDatos;
  }

  async function fiar(
    cuenta: { accessToken: string },
    clienteId: string,
    monto: number,
  ): Promise<VentaDatos> {
    const res = await http()
      .post('/api/ventas')
      .set('Authorization', como(cuenta))
      .send({ items: [{ precioUnit: monto }], metodoPago: 'FIADO', clienteId })
      .expect(201);
    return res.body as VentaDatos;
  }

  const abonar = (cuenta: { accessToken: string }, clienteId: string, monto: number) =>
    http()
      .post('/api/fiado/abonos')
      .set('Authorization', como(cuenta))
      .send({ clienteId, monto, metodoPago: 'EFECTIVO' });

  async function estado(cuenta: { accessToken: string }, id: string): Promise<EstadoCuenta> {
    const res = await http()
      .get(`/api/clientes/${id}/estado-cuenta`)
      .set('Authorization', como(cuenta))
      .expect(200);
    return res.body as EstadoCuenta;
  }

  /** El saldo que reporta la API es fiados no anulados − abonos no anulados, recalculado aquí. */
  function expectCuadra(e: EstadoCuenta) {
    const fiados = e.movimientos
      .filter((m) => m.tipo === 'FIADO' && m.estado === 'COMPLETADA')
      .reduce((s, m) => s + m.monto, 0);
    const abonos = e.movimientos
      .filter((m) => m.tipo === 'ABONO' && !m.anulado)
      .reduce((s, m) => s + m.monto, 0);
    expect(e.fiado).toBe(fiados);
    expect(e.abonado).toBe(abonos);
    expect(e.saldo).toBe(fiados - abonos);
    expect(e.cliente.saldo).toBe(e.saldo);
    expect(e.movimientos.at(-1)?.saldo ?? 0).toBe(e.saldo);
  }

  beforeAll(async () => {
    app = await crearApp();
    dueno = await registrar(app, 'Colmado Fiado', { conCaja: true });
    otro = await registrar(app, 'Colmado Vecino Fiado', { conCaja: true });
    const email = correoUnico('cajero-fiado');
    await http()
      .post('/api/usuarios')
      .set('Authorization', como(dueno))
      .send({ nombre: 'Cajero', email, password: PASSWORD, rol: 'CAJERO' })
      .expect(201);
    cajero = (await http().post('/api/auth/login').send({ email, password: PASSWORD }).expect(200))
      .body as { accessToken: string };
  });

  afterAll(async () => {
    await app.close();
  });

  describe('fiado apagado y cumpleaños', () => {
    it('guarda el cumpleaños del cliente y lo cambia', async () => {
      const cliente = await crearCliente(dueno, { cumpleanos: '03-14' });
      expect(cliente.cumpleanos).toBe('03-14');
      const res = await http()
        .patch(`/api/clientes/${cliente.id}`)
        .set('Authorization', como(dueno))
        .send({ cumpleanos: '' })
        .expect(200);
      expect((res.body as ClienteDatos).cumpleanos).toBeNull();
      await http()
        .post('/api/clientes')
        .set('Authorization', como(dueno))
        .send({ nombre: 'Ana', cumpleanos: '02-30' })
        .expect(400);
    });

    it('con el fiado apagado no se vende fiado; las demás ventas siguen', async () => {
      const cuenta = await registrar(app, 'Tienda Sin Fiado', { conCaja: true });
      const cliente = await crearCliente(cuenta);
      await http()
        .patch('/api/negocio')
        .set('Authorization', como(cuenta))
        .send({ usaFiado: false, diasCambio: 7 })
        .expect(200)
        .expect((res) => {
          expect(res.body).toMatchObject({ usaFiado: false, diasCambio: 7 });
        });

      const res = await http()
        .post('/api/ventas')
        .set('Authorization', como(cuenta))
        .send({ items: [{ precioUnit: 10_000 }], metodoPago: 'FIADO', clienteId: cliente.id })
        .expect(409);
      expect(res.body).toMatchObject({ code: 'FIADO_APAGADO' });
      await http()
        .post('/api/ventas')
        .set('Authorization', como(cuenta))
        .send({ items: [{ precioUnit: 10_000 }], metodoPago: 'EFECTIVO', recibido: 10_000 })
        .expect(201);
    });
  });

  describe('clientes', () => {
    it('crea, busca por nombre o teléfono y edita', async () => {
      const cliente = await crearCliente(dueno, {
        nombre: 'Juan Buscable',
        telefono: '(829) 555-7788',
        nota: 'Vive en la esquina',
      });
      expect(cliente).toMatchObject({ telefono: '8295557788', saldo: 0 });

      for (const buscar of ['buscable', '557788']) {
        const res = await http()
          .get(`/api/clientes?buscar=${buscar}`)
          .set('Authorization', como(dueno))
          .expect(200);
        expect((res.body as ClienteDatos[]).map((c) => c.id)).toEqual([cliente.id]);
      }

      const editado = await http()
        .patch(`/api/clientes/${cliente.id}`)
        .set('Authorization', como(dueno))
        .send({ telefono: '', nota: null })
        .expect(200);
      expect(editado.body).toMatchObject({ nombre: 'Juan Buscable', telefono: null, nota: null });
    });

    it('el cajero crea clientes pero no los edita ni los desactiva', async () => {
      const cliente = await crearCliente(cajero, { nombre: 'Del Cajero' });
      await http()
        .patch(`/api/clientes/${cliente.id}`)
        .set('Authorization', como(cajero))
        .send({ nombre: 'X' })
        .expect(403);
      await http()
        .delete(`/api/clientes/${cliente.id}`)
        .set('Authorization', como(cajero))
        .expect(403);
    });

    it('desactivar no borra: conserva el saldo, no se le fía y se puede activar de nuevo', async () => {
      const cliente = await crearCliente(dueno, { nombre: 'Marta Inactiva' });
      await fiar(dueno, cliente.id, 5000);
      await http()
        .delete(`/api/clientes/${cliente.id}`)
        .set('Authorization', como(dueno))
        .expect(204);

      const leido = (
        await http()
          .get(`/api/clientes/${cliente.id}`)
          .set('Authorization', como(dueno))
          .expect(200)
      ).body as ClienteDatos;
      expect(leido).toMatchObject({ activo: false, saldo: 5000 });

      // No aparece en la lista normal, sí en la de inactivos (solo el dueño) y entre los deudores.
      const activos = (
        await http().get('/api/clientes?buscar=Marta').set('Authorization', como(dueno)).expect(200)
      ).body as ClienteDatos[];
      expect(activos).toEqual([]);
      const inactivos = (
        await http()
          .get('/api/clientes?inactivos=true&buscar=Marta')
          .set('Authorization', como(dueno))
          .expect(200)
      ).body as ClienteDatos[];
      expect(inactivos.map((c) => c.id)).toEqual([cliente.id]);
      await http()
        .get('/api/clientes?inactivos=true')
        .set('Authorization', como(cajero))
        .expect(403);
      const deudores = (
        await http().get('/api/fiado/deudores').set('Authorization', como(dueno)).expect(200)
      ).body as ListaDeudores;
      expect(deudores.deudores.some((d) => d.id === cliente.id)).toBe(true);

      // No se le fía, pero sí puede abonar.
      const res = await http()
        .post('/api/ventas')
        .set('Authorization', como(dueno))
        .send({ items: [{ precioUnit: 1000 }], metodoPago: 'FIADO', clienteId: cliente.id })
        .expect(409);
      expect(res.body).toMatchObject({ code: 'CLIENTE_INACTIVO' });
      await abonar(dueno, cliente.id, 1000).expect(201);

      await http()
        .patch(`/api/clientes/${cliente.id}`)
        .set('Authorization', como(dueno))
        .send({ activo: true })
        .expect(200);
      await fiar(dueno, cliente.id, 2000);
    });

    it('el dueño anula un abono: vuelve al saldo, sale de la caja y queda auditado', async () => {
      const cliente = await crearCliente(dueno, { nombre: 'Pedro Anulado' });
      await fiar(dueno, cliente.id, 10000);
      const abono = (await abonar(dueno, cliente.id, 4000).expect(201)).body as AbonoRespuesta;
      expect(abono.saldo).toBe(6000);
      const cajaAntes = (
        await http().get('/api/caja/actual').set('Authorization', como(dueno)).expect(200)
      ).body as CajaActual;

      await http()
        .post(`/api/fiado/abonos/${abono.abono.id}/anular`)
        .set('Authorization', como(cajero))
        .send({ motivo: 'Error' })
        .expect(403);
      const sinMotivo = await http()
        .post(`/api/fiado/abonos/${abono.abono.id}/anular`)
        .set('Authorization', como(dueno))
        .send({ motivo: ' ' })
        .expect(400);
      expect(sinMotivo.body).toMatchObject({ message: 'Escribe por qué anulas el abono.' });

      const anulado = (
        await http()
          .post(`/api/fiado/abonos/${abono.abono.id}/anular`)
          .set('Authorization', como(dueno))
          .send({ motivo: 'Se registró dos veces' })
          .expect(200)
      ).body as AbonoRespuesta;
      expect(anulado.saldo).toBe(10000);

      const e = await estado(dueno, cliente.id);
      expectCuadra(e);
      expect(e.saldo).toBe(10000);
      expect(e.movimientos.at(-1)).toMatchObject({
        tipo: 'ABONO',
        anulado: true,
        motivoAnulacion: 'Se registró dos veces',
        saldo: 10000,
      });

      // El efectivo del abono ya no se espera en la caja.
      const cajaDespues = (
        await http().get('/api/caja/actual').set('Authorization', como(dueno)).expect(200)
      ).body as CajaActual;
      expect(cajaDespues.caja?.resumen.abonosEfectivo).toBe(
        (cajaAntes.caja?.resumen.abonosEfectivo ?? 0) - 4000,
      );

      const otraVez = await http()
        .post(`/api/fiado/abonos/${abono.abono.id}/anular`)
        .set('Authorization', como(dueno))
        .send({ motivo: 'Otra vez' })
        .expect(409);
      expect(otraVez.body).toMatchObject({ code: 'ABONO_YA_ANULADO' });
      // Otro negocio no lo encuentra.
      await http()
        .post(`/api/fiado/abonos/${abono.abono.id}/anular`)
        .set('Authorization', como(otro))
        .send({ motivo: 'Ajeno' })
        .expect(404);
    });

    it('acepta teléfonos extranjeros con el código del país', async () => {
      const cliente = await crearCliente(dueno, {
        nombre: 'Turista',
        telefono: '+34 612 34 56 78',
      });
      expect(cliente.telefono).toBe('+34612345678');
    });
    it('rechaza teléfonos incompletos', async () => {
      const res = await http()
        .post('/api/clientes')
        .set('Authorization', como(dueno))
        .send({ nombre: 'Ana', telefono: '555-1234' })
        .expect(400);
      expect(res.body).toMatchObject({ code: 'DATOS_INVALIDOS' });
    });
  });

  describe('saldo = fiados − abonos', () => {
    it('cuadra después de fiar, abonar y anular', async () => {
      const cliente = await crearCliente(dueno, { nombre: 'Pedro Cuadre' });

      // Fiado sin cliente: 400.
      await http()
        .post('/api/ventas')
        .set('Authorization', como(dueno))
        .send({ items: [{ precioUnit: 1000 }], metodoPago: 'FIADO' })
        .expect(400);

      await fiar(dueno, cliente.id, 50000);
      const segunda = await fiar(cajero, cliente.id, 30000);
      expect(segunda).toMatchObject({
        recibido: null,
        devuelta: null,
        cliente: { id: cliente.id },
      });
      expectCuadra(await estado(dueno, cliente.id));

      const abono = (await abonar(cajero, cliente.id, 20000).expect(201)).body as AbonoRespuesta;
      expect(abono.saldo).toBe(60000);

      let e = await estado(dueno, cliente.id);
      expect(e).toMatchObject({ fiado: 80000, abonado: 20000, saldo: 60000 });
      expectCuadra(e);
      expect(e.movimientos.map((m) => [m.tipo, m.saldo])).toEqual([
        ['FIADO', 50000],
        ['FIADO', 80000],
        ['ABONO', 60000],
      ]);

      // Anular una venta fiada la saca del saldo (revierte el fiado).
      await http()
        .post(`/api/ventas/${segunda.id}/anular`)
        .set('Authorization', como(dueno))
        .send({ motivo: 'Se lo llevó por error' })
        .expect(200);
      e = await estado(dueno, cliente.id);
      expect(e).toMatchObject({ fiado: 50000, abonado: 20000, saldo: 30000 });
      expect(e.movimientos[1]).toMatchObject({ tipo: 'FIADO', estado: 'ANULADA', monto: 30000 });
      expectCuadra(e);

      const leido = await http()
        .get(`/api/clientes/${cliente.id}`)
        .set('Authorization', como(dueno))
        .expect(200);
      expect((leido.body as ClienteDatos).saldo).toBe(30000);
    });

    it('no abona más de lo que debe ni a quien no debe', async () => {
      const cliente = await crearCliente(dueno, { nombre: 'Lucía Tope' });
      let res = await abonar(dueno, cliente.id, 100).expect(409);
      expect(res.body).toMatchObject({ code: 'SIN_DEUDA' });

      await fiar(dueno, cliente.id, 25000);
      res = await abonar(dueno, cliente.id, 25001).expect(409);
      expect(res.body).toMatchObject({
        code: 'ABONO_MAYOR_QUE_SALDO',
        message: 'Lucía Tope debe RD$ 250.00. El abono no puede ser mayor.',
      });

      const pago = (await abonar(dueno, cliente.id, 25000).expect(201)).body as AbonoRespuesta;
      expect(pago.saldo).toBe(0);
    });

    it('abonos simultáneos nunca dejan el saldo en negativo', async () => {
      const cliente = await crearCliente(dueno, { nombre: 'Carlos Simultáneo' });
      await fiar(dueno, cliente.id, 10000);

      const respuestas = await Promise.all(
        Array.from({ length: 5 }, () => abonar(dueno, cliente.id, 4000)),
      );
      const ok = respuestas.filter((r) => r.status === 201).length;
      expect(ok).toBe(2);
      expect(respuestas.filter((r) => r.status === 409)).toHaveLength(3);

      const e = await estado(dueno, cliente.id);
      expect(e.saldo).toBe(2000);
      expectCuadra(e);
    });

    it('lista los deudores del que más debe al que menos, con el total', async () => {
      const negocio = await registrar(app, 'Colmado Deudores', { conCaja: true });
      const a = await crearCliente(negocio, { nombre: 'Debe poco' });
      const b = await crearCliente(negocio, { nombre: 'Debe mucho' });
      const c = await crearCliente(negocio, { nombre: 'Ya pagó' });
      await crearCliente(negocio, { nombre: 'Nunca fió' });
      await fiar(negocio, a.id, 1000);
      await fiar(negocio, b.id, 9000);
      await fiar(negocio, c.id, 5000);
      await abonar(negocio, c.id, 5000).expect(201);

      const res = await http()
        .get('/api/fiado/deudores')
        .set('Authorization', como(negocio))
        .expect(200);
      const lista = res.body as ListaDeudores;
      expect(lista.deudores.map((d) => [d.nombre, d.saldo])).toEqual([
        ['Debe mucho', 9000],
        ['Debe poco', 1000],
      ]);
      expect(lista.total).toBe(10000);

      const todos = await http()
        .get('/api/clientes')
        .set('Authorization', como(negocio))
        .expect(200);
      expect((todos.body as ClienteDatos[]).map((x) => x.nombre)).toEqual([
        'Debe mucho',
        'Debe poco',
        'Nunca fió',
        'Ya pagó',
      ]);
    });
  });

  describe('aislamiento entre negocios', () => {
    it('no se ve, ni se fía, ni se abona a un cliente de otro negocio', async () => {
      const ajeno = await crearCliente(otro, { nombre: 'Cliente Ajeno' });
      await fiar(otro, ajeno.id, 7000);

      await http().get(`/api/clientes/${ajeno.id}`).set('Authorization', como(dueno)).expect(404);
      await http()
        .get(`/api/clientes/${ajeno.id}/estado-cuenta`)
        .set('Authorization', como(dueno))
        .expect(404);
      await http()
        .patch(`/api/clientes/${ajeno.id}`)
        .set('Authorization', como(dueno))
        .send({ nombre: 'Hackeado' })
        .expect(404);
      await http()
        .post('/api/ventas')
        .set('Authorization', como(dueno))
        .send({ items: [{ precioUnit: 1000 }], metodoPago: 'FIADO', clienteId: ajeno.id })
        .expect(404);
      await abonar(dueno, ajeno.id, 1000).expect(404);

      const deudores = (
        await http().get('/api/fiado/deudores').set('Authorization', como(dueno)).expect(200)
      ).body as ListaDeudores;
      expect(deudores.deudores.some((d) => d.id === ajeno.id)).toBe(false);
      expect((await estado(otro, ajeno.id)).saldo).toBe(7000);
    });
  });
});
