import type { ReporteVendedores, SesionRespuesta, Vendedor, VentaDatos } from '@cuadre/shared';
import { diaEnRD } from '@cuadre/shared';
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
 * Vendedores y comisiones: el dueño los maneja en Ajustes, quien cobra elige quién atendió
 * (obligatorio si hay vendedores activos) y el reporte suma lo vendido y la comisión de cada uno.
 */
describe('Vendedores (e2e)', () => {
  let app: AppDePrueba;
  let dueno: Cuenta;
  let cajero: { accessToken: string };
  let otro: Cuenta;
  const hoy = diaEnRD();

  const http = () => request(app.getHttpServer());
  const como = (c: { accessToken: string }) => `Bearer ${c.accessToken}`;
  const vender = (cuenta: { accessToken: string }, cuerpo: Record<string, unknown>) =>
    http().post('/api/ventas').set('Authorization', como(cuenta)).send(cuerpo);
  const reporte = async (cuenta: { accessToken: string }) =>
    (
      await http()
        .get(`/api/reportes/vendedores?desde=${hoy}&hasta=${hoy}`)
        .set('Authorization', como(cuenta))
        .expect(200)
    ).body as ReporteVendedores;

  beforeAll(async () => {
    app = await crearApp();
    dueno = await registrar(app, 'Tienda Las Vendedoras', { conCaja: true });
    otro = await registrar(app, 'Otra tienda', { conCaja: true });
    const email = correoUnico('cajera');
    await http()
      .post('/api/usuarios')
      .set('Authorization', como(dueno))
      .send({ nombre: 'Cajera', email, password: PASSWORD, rol: 'CAJERO' })
      .expect(201);
    const login = await http()
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    cajero = { accessToken: (login.body as SesionRespuesta).accessToken };
  });

  afterAll(async () => {
    await app.close();
  });

  it('sin vendedores se vende como siempre (sin vendedor ni comisión)', async () => {
    const venta = (
      await vender(dueno, { items: [{ precioUnit: 20000 }], metodoPago: 'EFECTIVO' }).expect(201)
    ).body as VentaDatos;
    expect(venta.vendedor).toBeNull();
  });

  it('el dueño registra vendedores con su ficha, se eligen al vender y salen en el reporte', async () => {
    const crear = (datos: Record<string, unknown>) =>
      http()
        .post('/api/vendedores')
        .set('Authorization', como(dueno))
        .send(datos)
        .expect(201)
        .then((r) => r.body as Vendedor);
    const maria = await crear({
      nombre: 'María',
      cedula: '001-1234567-8',
      telefono: '(809) 555-0123',
      direccion: 'Calle Duarte #12',
    });
    const ana = await crear({ nombre: 'Ana' });
    expect(maria).toMatchObject({
      nombre: 'María',
      cedula: '00112345678',
      telefono: '8095550123',
      direccion: 'Calle Duarte #12',
      activo: true,
    });
    expect(ana).toMatchObject({ cedula: null, telefono: null, direccion: null });

    // Cédula mal escrita o el % de antes: 400.
    const mala = await http()
      .post('/api/vendedores')
      .set('Authorization', como(dueno))
      .send({ nombre: 'Luisa', cedula: '123' })
      .expect(400);
    expect(mala.body).toMatchObject({ message: 'La cédula lleva 11 dígitos, como 001-1234567-8.' });
    await http()
      .post('/api/vendedores')
      .set('Authorization', como(dueno))
      .send({ nombre: 'Luisa', comisionPorcentaje: 5 })
      .expect(400);

    // El cajero no agrega vendedores y los ve sin datos personales.
    await http()
      .post('/api/vendedores')
      .set('Authorization', como(cajero))
      .send({ nombre: 'Yo' })
      .expect(403);
    const vistaCajero = (
      await http().get('/api/vendedores').set('Authorization', como(cajero)).expect(200)
    ).body as Vendedor[];
    expect(vistaCajero.map((v) => [v.nombre, v.cedula, v.telefono, v.direccion])).toEqual([
      ['Ana', null, null, null],
      ['María', null, null, null],
    ]);

    // Ya hay vendedores: elegir quién atendió es obligatorio.
    const sinElegir = await vender(cajero, {
      items: [{ precioUnit: 10000 }],
      metodoPago: 'EFECTIVO',
    }).expect(400);
    expect(sinElegir.body).toMatchObject({ code: 'VENDEDOR_REQUERIDO' });
    // Un vendedor de otro negocio no sirve.
    const ajeno = (
      await http()
        .post('/api/vendedores')
        .set('Authorization', como(otro))
        .send({ nombre: 'Ajeno' })
        .expect(201)
    ).body as Vendedor;
    await vender(cajero, {
      items: [{ precioUnit: 10000 }],
      metodoPago: 'EFECTIVO',
      vendedorId: ajeno.id,
    }).expect(404);

    // María: 1,180 (con ITBIS 18 %) + 500 combinada = 1,680.
    const v1 = (
      await vender(cajero, {
        items: [{ precioUnit: 118000, itbis: 18 }],
        metodoPago: 'TARJETA',
        vendedorId: maria.id,
      }).expect(201)
    ).body as VentaDatos;
    expect(v1.vendedor).toEqual({ id: maria.id, nombre: 'María' });
    await vender(cajero, {
      items: [{ precioUnit: 50000 }],
      metodoPago: 'MIXTO',
      pagos: [
        { metodo: 'EFECTIVO', monto: 20000 },
        { metodo: 'TRANSFERENCIA', monto: 30000 },
      ],
      vendedorId: maria.id,
    }).expect(201);
    // Ana: 333.33. Luego se anula otra de Ana: no cuenta.
    await vender(cajero, {
      items: [{ precioUnit: 33333 }],
      metodoPago: 'EFECTIVO',
      vendedorId: ana.id,
    }).expect(201);
    const anulada = (
      await vender(cajero, {
        items: [{ precioUnit: 90000 }],
        metodoPago: 'EFECTIVO',
        vendedorId: ana.id,
      }).expect(201)
    ).body as VentaDatos;
    await http()
      .post(`/api/ventas/${anulada.id}/anular`)
      .set('Authorization', como(dueno))
      .send({ motivo: 'Prueba' })
      .expect(200);

    // Sin rangos de comisión: el reporte suma lo vendido, con comisión 0.
    const r = await reporte(dueno);
    expect(r.modo).toBe('SIN_RANGOS');
    expect(r.vendedores).toEqual([
      {
        vendedorId: maria.id,
        nombre: 'María',
        comisionPct: null,
        activo: true,
        cantidadVentas: 2,
        totalVendido: 168000,
        comision: 0,
      },
      {
        vendedorId: ana.id,
        nombre: 'Ana',
        comisionPct: null,
        activo: true,
        cantidadVentas: 1,
        totalVendido: 33333,
        comision: 0,
      },
      {
        vendedorId: null,
        nombre: 'Sin vendedor',
        comisionPct: null,
        activo: true,
        cantidadVentas: 1,
        totalVendido: 20000,
        comision: 0,
      },
    ]);
    expect(r.totales).toEqual({ cantidadVentas: 4, totalVendido: 221333, comision: 0 });

    // El reporte de comisiones es solo del dueño; y no mezcla negocios.
    await http()
      .get(`/api/reportes/vendedores?desde=${hoy}&hasta=${hoy}`)
      .set('Authorization', como(cajero))
      .expect(403);
    const delOtro = await reporte(otro);
    expect(delOtro.vendedores.map((v) => v.nombre)).toEqual(['Ajeno']);

    // Desactivada, Ana ya no se puede elegir, pero sigue en el reporte por sus ventas.
    await http()
      .patch(`/api/vendedores/${ana.id}`)
      .set('Authorization', como(dueno))
      .send({ activo: false })
      .expect(200);
    const inactiva = await vender(cajero, {
      items: [{ precioUnit: 10000 }],
      metodoPago: 'EFECTIVO',
      vendedorId: ana.id,
    }).expect(409);
    expect(inactiva.body).toMatchObject({ code: 'VENDEDOR_INACTIVO' });
    expect((await reporte(dueno)).vendedores.map((v) => [v.nombre, v.activo])).toEqual([
      ['María', true],
      ['Ana', false],
      ['Sin vendedor', true],
    ]);
  });

  it('no cambia vendedores de otro negocio', async () => {
    const [ajeno] = (
      await http().get('/api/vendedores').set('Authorization', como(otro)).expect(200)
    ).body as Vendedor[];
    await http()
      .patch(`/api/vendedores/${ajeno?.id ?? ''}`)
      .set('Authorization', como(dueno))
      .send({ nombre: 'Robado' })
      .expect(404);
  });
});
